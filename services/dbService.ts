/**
 * API Service (Persistent Database)
 * Replaces old localStorage with real API calls to backend
 */

import { Transaction, SavingsMission, RecurringTransaction, UserSettings, Budget, BudgetCategory, Wallet } from '../types';
import { authService } from './authService';

const resolveBaseUrl = () => {
  const configured = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
  if (configured && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured) && typeof window !== 'undefined' && !['localhost', '127.0.0.1'].includes(window.location.hostname)) {
    return '';
  }
  return configured;
};
const BASE_URL = resolveBaseUrl();
const API_URL = `${BASE_URL}/api`;

interface UserData {
  transactions: Transaction[];
  savingsMissions: SavingsMission[];
  recurringTransactions: RecurringTransaction[];
  wallets?: Wallet[];
  settings?: UserSettings;
}

const getHeaders = (token?: string | null): Record<string, string> => {
  const resolved = token ?? authService.getStoredAccessToken();
  return {
    'Content-Type': 'application/json',
    ...authService.getAuthHeaders(resolved)
  };
};

// Authenticated Fetch with Proactive Refresh & Retry (never logs out on transient network/5xx failures)
const fetchWithAuth = async (url: string, options: RequestInit = {}) => {
  const validToken = await authService.getValidAccessToken();
  if (!validToken) {
    // refreshAccessToken() already signed out if the server explicitly revoked the session (401/403).
    // If session is still present, this was a temporary offline/5xx error: keep the session alive.
    const hasSession = authService.hasStoredSession();
    return new Response(
      JSON.stringify({
        message: hasSession
          ? 'Sin conexión temporalmente. Tu sesión sigue activa.'
          : 'Tu sesión expiró. Inicia sesión nuevamente.'
      }),
      { status: hasSession ? 503 : 401, headers: { 'Content-Type': 'application/json' } }
    );
  }

  let response = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      ...getHeaders(validToken),
      ...options.headers
    }
  });

  if (response.status === 401) {
    const newToken = await authService.refreshAccessToken();
    if (newToken) {
      response = await fetch(url, {
        ...options,
        credentials: 'include',
        headers: {
          ...getHeaders(newToken),
          ...options.headers
        }
      });
    } else if (authService.hasStoredSession()) {
      return new Response(
        JSON.stringify({ message: 'Sin conexión temporalmente. Tu sesión sigue activa.' }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      );
    }
  }

  return response;
};

const hasToken = () => authService.hasStoredSession();

export const dbService = {
  async getUserData(_userId: string): Promise<UserData> {
    if (!hasToken()) return { transactions: [], savingsMissions: [], recurringTransactions: [], wallets: [] };

    const [txRes, recurringRes, walletRes] = await Promise.all([
      fetchWithAuth(`${API_URL}/transactions`),
      fetchWithAuth(`${API_URL}/recurring`),
      fetchWithAuth(`${API_URL}/wallets`).catch(() => null),
    ]);

    if (txRes.status === 401) {
      throw new Error('Sesión expirada');
    }

    if (!txRes.ok) {
      throw new Error(`Error al cargar transacciones (${txRes.status})`);
    }

    const transactionsRaw = await txRes.json();
    const recurringRaw = recurringRes.ok ? await recurringRes.json() : [];
    const walletsRaw = walletRes && walletRes.ok ? await walletRes.json() : [];

    const transactions: Transaction[] = Array.isArray(transactionsRaw)
      ? transactionsRaw.map((t: any) => ({ ...t, id: t._id }))
      : [];
    const recurring: RecurringTransaction[] = Array.isArray(recurringRaw)
      ? recurringRaw.map((r: any) => ({ ...r, id: r._id }))
      : [];
    const wallets: Wallet[] = Array.isArray(walletsRaw)
      ? walletsRaw.map((w: any) => ({ ...w, id: w._id }))
      : [];

    return {
      transactions,
      savingsMissions: [],
      recurringTransactions: recurring,
      wallets,
    };
  },

  // --- Wallets / Accounts ---
  async getWallets(): Promise<Wallet[]> {
    if (!hasToken()) return [];
    const res = await fetchWithAuth(`${API_URL}/wallets`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data.map((w: any) => ({ ...w, id: w._id })) : [];
  },

  async createWallet(wallet: Partial<Wallet>): Promise<Wallet> {
    const res = await fetchWithAuth(`${API_URL}/wallets`, {
      method: 'POST',
      body: JSON.stringify(wallet)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Error al crear la billetera');
    }
    const data = await res.json();
    return { ...data, id: data._id };
  },

  async updateWallet(walletId: string, updates: Partial<Wallet>): Promise<Wallet> {
    const res = await fetchWithAuth(`${API_URL}/wallets/${walletId}`, {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
    if (!res.ok) throw new Error('Error al actualizar la billetera');
    const data = await res.json();
    return { ...data, id: data._id };
  },

  async deleteWallet(walletId: string): Promise<void> {
    const res = await fetchWithAuth(`${API_URL}/wallets/${walletId}`, {
      method: 'DELETE'
    });
    if (!res.ok) throw new Error('Error al eliminar la billetera');
  },

  async addUserTransaction(_userId: string, transaction: Transaction): Promise<Transaction> {
    const res = await fetchWithAuth(`${API_URL}/transactions`, {
      method: 'POST',
      body: JSON.stringify(transaction)
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      console.error("Server Synchronization Error:", errBody);
      throw new Error(errBody.message || 'Failed to add transaction');
    }
    const data = await res.json();
    return { ...data, id: data._id };
  },

  async updateUserTransaction(_userId: string, transactionId: string, updates: Partial<Transaction>): Promise<Transaction> {
    const res = await fetchWithAuth(`${API_URL}/transactions/${transactionId}`, {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
    if (!res.ok) throw new Error('Failed to update transaction');
    const data = await res.json();
    return { ...data, id: data._id };
  },

  async deleteUserTransaction(_userId: string, transactionId: string): Promise<void> {
    const res = await fetchWithAuth(`${API_URL}/transactions/${transactionId}`, {
      method: 'DELETE'
    });
    if (!res.ok) throw new Error('Failed to delete transaction');
  },

  // --- Missions ---
  async addMission(_userId: string, mission: SavingsMission): Promise<SavingsMission> {
    const res = await fetchWithAuth(`${API_URL}/missions`, {
      method: 'POST',
      body: JSON.stringify(mission)
    });
    if (!res.ok) throw new Error('Failed to add mission');
    const data = await res.json();
    return { ...data, id: data._id };
  },

  async updateMission(_userId: string, mission: SavingsMission): Promise<SavingsMission> {
    const res = await fetchWithAuth(`${API_URL}/missions/${mission.id}`, {
      method: 'PUT',
      body: JSON.stringify(mission)
    });
    if (!res.ok) throw new Error('Failed to update mission');
    const data = await res.json();
    return { ...data, id: data._id };
  },

  async updateUserRecurringTransactions(_userId: string, recurring: RecurringTransaction[]): Promise<void> {
    const res = await fetchWithAuth(`${API_URL}/recurring/sync`, {
      method: 'POST',
      body: JSON.stringify({ items: recurring })
    });

    if (!res.ok) {
      throw new Error('Failed to sync recurring transactions');
    }
  },

  async updateUserSettings(_userId: string, _settings: any): Promise<void> {
    // Theme is persisted locally in localStorage
  },

  // --- Budgets ---
  async getBudgetForMonth(month: string): Promise<Budget | null> {
    const res = await fetchWithAuth(`${API_URL}/budgets/${month}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data ? { ...data, id: data._id } : null;
  },

  async updateBudgetForMonth(month: string, expectedIncome: number, categories: BudgetCategory[]): Promise<Budget> {
    const res = await fetchWithAuth(`${API_URL}/budgets/${month}`, {
      method: 'PUT',
      body: JSON.stringify({ expectedIncome, categories })
    });
    if (!res.ok) throw new Error('Failed to update budget');
    const data = await res.json();
    return { ...data, id: data._id };
  }
};
