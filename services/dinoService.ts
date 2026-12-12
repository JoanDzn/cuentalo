import { DinoMessage } from '../types';
import { authService } from './authService';

const resolveBaseUrl = () => {
  const configured = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
  if (
    configured &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured) &&
    typeof window !== 'undefined' &&
    !['localhost', '127.0.0.1'].includes(window.location.hostname)
  ) {
    return '';
  }
  return configured;
};

const API_URL = `${resolveBaseUrl()}/api/ai/dino`;

async function fetchDinoAuth(path: string, options: RequestInit = {}) {
  const buildHeaders = (token: string | null) => ({
    'Content-Type': 'application/json',
    ...authService.getAuthHeaders(token),
    ...(options.headers || {}),
  });

  const initialToken = await authService.getValidAccessToken();
  if (!initialToken) {
    if (authService.hasStoredSession()) {
      throw new Error('Sin conexión temporalmente. Tu sesión sigue activa, intenta de nuevo.');
    }
    throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
  }

  let res = await fetch(`${API_URL}${path}`, { ...options, credentials: 'include', headers: buildHeaders(initialToken) });

  if (res.status === 401) {
    const newToken = await authService.refreshAccessToken();
    if (newToken) {
      res = await fetch(`${API_URL}${path}`, { ...options, credentials: 'include', headers: buildHeaders(newToken) });
    } else if (authService.hasStoredSession()) {
      throw new Error('Sin conexión temporalmente. Tu sesión sigue activa, intenta de nuevo.');
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || `Error del servidor (${res.status})`);
  }
  return data;
}

export interface DinoHistoryResponse {
  messages: DinoMessage[];
  memoryNotes: string[];
  suggestions: string[];
}

export interface DinoChatResponse {
  userMessage: DinoMessage;
  assistantMessage: DinoMessage;
  didMutateData: boolean;
  mode: 'ai' | 'local';
}

export interface DinoActionResolutionResponse {
  status: 'confirmed' | 'cancelled' | 'undone';
  message: string;
  didMutateData: boolean;
}

export const dinoService = {
  async getHistory(): Promise<DinoHistoryResponse> {
    return fetchDinoAuth('/history', { method: 'GET' });
  },

  async sendMessage(message: string): Promise<DinoChatResponse> {
    return fetchDinoAuth('/chat', {
      method: 'POST',
      body: JSON.stringify({ message: message.trim() }),
    });
  },

  async confirmAction(actionId: string, decision: 'confirm' | 'cancel'): Promise<DinoActionResolutionResponse> {
    return fetchDinoAuth('/confirm', {
      method: 'POST',
      body: JSON.stringify({ actionId, decision }),
    });
  },

  async undoAction(actionId: string): Promise<DinoActionResolutionResponse> {
    return fetchDinoAuth('/undo', {
      method: 'POST',
      body: JSON.stringify({ actionId }),
    });
  },

  async clearHistory(): Promise<{ ok: boolean; suggestions: string[] }> {
    return fetchDinoAuth('/history', { method: 'DELETE' });
  },
};
