import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import Dashboard from '../components/Dashboard';
import VoiceInput, { matchWalletByHint } from '../components/VoiceInput';
import EditModal from '../components/EditModal';
import ProfileDrawer from '../components/ProfileDrawer';
import SubscriptionsModal from '../components/SubscriptionsModal';
import { Transaction, ExpenseAnalysis, RateData, RecurringTransaction, Wallet } from '../types';
import { getAllRates } from '../services/exchangeRateService';
import { authService, User } from '../services/authService';
import { dbService } from '../services/dbService';
import { OnboardingTour } from '../components/OnboardingTour';
import { AccountSetupWizard } from '../components/AccountSetupWizard';
import { normalizeToUSD, getVenezuelaTodayYMD, getVenezuelaDateParts } from '../utils/financeUtils';
import CurrencyConverterModal from '../components/CurrencyConverterModal';

// Tasas por defecto (Fallback)
const DEFAULT_RATES: RateData = {
  bcv: 341.74,
  euro: 395.0,
  usdt: 500.0
};

function readAppliedRecurringIds(storageKey: string): Set<string> | 'ALL' {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return new Set();
    if (raw === 'true') return 'ALL';
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return new Set(parsed.map(String));
  } catch {
    // Ignore malformed value
  }
  return new Set();
}

function saveAppliedRecurringId(storageKey: string, recurringId: string) {
  try {
    const current = readAppliedRecurringIds(storageKey);
    if (current === 'ALL') return;
    current.add(recurringId);
    localStorage.setItem(storageKey, JSON.stringify(Array.from(current)));
  } catch {
    // Ignore storage quota errors
  }
}

const DashboardPage: React.FC = () => {
  const navigate = useNavigate();

  useEffect(() => {
    document.title = "Cuentalo | Dashboard";
  }, []);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recurringTransactions, setRecurringTransactions] = useState<RecurringTransaction[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  // Tracks which recurring IDs were already triggered in-memory this session
  const triggeredRecurringRef = useRef<Set<string>>(new Set());
  const previewTourTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [currentTransaction, setCurrentTransaction] = useState<Transaction | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [showSubscriptions, setShowSubscriptions] = useState(false);

  const [showRates, setShowRates] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);
  const [subscriptionModalTab, setSubscriptionModalTab] = useState<'expense' | 'income'>('expense');
  const [user, setUser] = useState<User | null>(null);

  const [isDarkMode, setIsDarkMode] = useState(() => {
    const savedTheme = localStorage.getItem('cuentalo_theme');
    return savedTheme !== 'light';
  });
  const [rates, setRates] = useState<RateData>(DEFAULT_RATES);
  const [dataLoading, setDataLoading] = useState<boolean>(true);
  const [showTour, setShowTour] = useState(false);
  const [showManualSetup, setShowManualSetup] = useState(false);
  const [isHoldingMic, setIsHoldingMic] = useState(false);
  const autoTourStartedForRef = useRef<string | null>(null);

  const needsInitialSetup = Boolean(user && user.onboardingCompleted === false);
  const isSetupOpen = needsInitialSetup || showManualSetup;

  useEffect(() => {
    return () => {
      if (previewTourTimerRef.current) clearTimeout(previewTourTimerRef.current);
    };
  }, []);

  // Start onboarding tour automatically ONCE right after initial setup completes
  useEffect(() => {
    const userId = user?.id;
    const onboardingDone = user?.onboardingCompleted !== false;
    const tourPending = user?.tourCompleted === false;

    if (!userId || dataLoading || !onboardingDone || !tourPending) return;
    if (autoTourStartedForRef.current === userId) return;

    const alreadyCompletedLocally = localStorage.getItem(`onboarding_completed_${userId}`) === 'true';
    if (alreadyCompletedLocally) {
      authService.updateUserProfile({ tourCompleted: true }).catch(() => {});
      return;
    }

    const timer = setTimeout(() => {
      autoTourStartedForRef.current = userId;
      setShowTour(true);
    }, 320);

    return () => clearTimeout(timer);
  }, [user?.id, user?.onboardingCompleted, user?.tourCompleted, dataLoading]);

  const handleTourComplete = () => {
    setShowTour(false);
    if (user) {
      localStorage.setItem(`onboarding_completed_${user.id}`, 'true');
      if (user.tourCompleted === false) {
        authService.updateUserProfile({ tourCompleted: true }).catch((err) => {
          console.error('Error marking tour completed:', err);
        });
      }
    }
  };

  const handleInitialSetupComplete = ({ user: updatedUser, wallets: createdWallets }: { user: User; wallets: Wallet[] }) => {
    const wasManualPreview = showManualSetup && !needsInitialSetup;
    setShowManualSetup(false);
    setUser(updatedUser);
    if (createdWallets.length > 0) {
      setWallets((prev) => {
        const existingIds = new Set(prev.map((w) => w.id));
        return [...prev, ...createdWallets.filter((w) => !existingIds.has(w.id))];
      });
    }
    if (wasManualPreview) {
      if (previewTourTimerRef.current) clearTimeout(previewTourTimerRef.current);
      previewTourTimerRef.current = setTimeout(() => setShowTour(true), 320);
    }
  };

  // Fetch user and data once per authenticated user id
  const loadedUserIdRef = useRef<string | null>(null);
  useEffect(() => {
    const unsubscribe = authService.onAuthStateChange(async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        loadedUserIdRef.current = null;
        triggeredRecurringRef.current.clear();
        navigate('/auth');
        return;
      }

      if (loadedUserIdRef.current === currentUser.id) return;
      loadedUserIdRef.current = currentUser.id;

      try {
        const [freshUser, userData] = await Promise.all([
          authService.refreshUser(),
          dbService.getUserData(currentUser.id),
        ]);
        if (freshUser) setUser(freshUser);

        setTransactions(userData.transactions);
        setRecurringTransactions(userData.recurringTransactions || []);
        setWallets(userData.wallets || []);
        if (!localStorage.getItem('cuentalo_theme') && userData.settings && userData.settings.theme) {
          setIsDarkMode(userData.settings.theme === 'dark');
        }
      } catch (e) {
        console.error("Error loading user data:", e);
      } finally {
        setDataLoading(false);
      }
    });
    return unsubscribe;
  }, [navigate]);

  // --- Auto-apply Recurring Transactions (per-item tracking in America/Caracas timezone) ---
  useEffect(() => {
    if (!user || dataLoading) return;

    const subscriptionItems = recurringTransactions.filter(
      r => !r.period && r.category !== 'Ahorro' && r.category !== 'Savings'
    );
    if (subscriptionItems.length === 0) return;

    const { year: currentYear, month: currentMonth, day: currentDay, monthKey } = getVenezuelaDateParts();
    const appliedKey = `recurring_applied_${user.id}_${monthKey}`;

    const appliedInStorage = readAppliedRecurringIds(appliedKey);
    const lastDayOfMonth = new Date(currentYear, currentMonth, 0).getDate();
    const existingThisMonth = transactions.filter(t => t.date && t.date.startsWith(monthKey));

    const toCreate: RecurringTransaction[] = [];
    for (const r of subscriptionItems) {
      const targetDay = Math.min(r.day, lastDayOfMonth);
      if (currentDay < targetDay) continue;

      const itemKey = `${monthKey}:${r.id}`;
      if (triggeredRecurringRef.current.has(itemKey)) continue;

      // Backward compatibility: if legacy 'true' flag exists AND item wasn't already recorded, only skip if it already exists in DB
      if (appliedInStorage !== 'ALL' && appliedInStorage.has(r.id)) {
        triggeredRecurringRef.current.add(itemKey);
        continue;
      }

      const rLower = r.name.toLowerCase();
      const alreadyExists = existingThisMonth.some(t => {
        const dLower = (t.description || '').toLowerCase();
        return dLower.includes(rLower) || rLower.includes(dLower);
      });

      if (alreadyExists) {
        triggeredRecurringRef.current.add(itemKey);
        saveAppliedRecurringId(appliedKey, r.id);
        continue;
      }

      if (appliedInStorage === 'ALL') {
        // Legacy boolean lock existed from earlier day of this month — only skip if targetDay === 1;
        // otherwise apply newly matured later-day items and migrate to per-ID list
        const migrated = existingThisMonth
          .map(t => subscriptionItems.find(s => (t.description || '').toLowerCase().includes(s.name.toLowerCase()))?.id)
          .filter(Boolean) as string[];
        localStorage.setItem(appliedKey, JSON.stringify(migrated));
      }

      triggeredRecurringRef.current.add(itemKey);
      toCreate.push(r);
    }

    if (toCreate.length === 0) return;

    const newTransactions: Array<{ tx: Transaction; recurringId: string }> = toCreate.map(r => {
      const targetDay = Math.min(r.day, lastDayOfMonth);
      const applyDate = `${monthKey}-${String(targetDay).padStart(2, '0')}`;
      return {
        recurringId: r.id,
        tx: {
          id: `recurring_${r.id}_${monthKey}_${Date.now()}_${Math.random().toString(36).slice(2)}`,
          description: r.name,
          amount: r.amount,
          category: r.category || (r.type === 'income' ? 'Ingreso Fijo' : 'Gasto Fijo'),
          date: applyDate,
          type: r.type,
          originalAmount: r.amount,
          originalCurrency: 'USD' as const,
          rateType: undefined,
          rateValue: undefined,
          createdAt: new Date().toISOString(),
        }
      };
    });

    setTransactions(prev => [...newTransactions.map(item => item.tx), ...prev]);

    newTransactions.forEach(({ tx, recurringId }) => {
      dbService.addUserTransaction(user.id, tx)
        .then(savedTx => {
          saveAppliedRecurringId(appliedKey, recurringId);
          setTransactions(prev => prev.map(item => item.id === tx.id ? savedTx : item));
        })
        .catch(err => {
          console.error('[Recurring] Error saving:', err);
          triggeredRecurringRef.current.delete(`${monthKey}:${recurringId}`);
          setTransactions(prev => prev.filter(item => item.id !== tx.id));
        });
    });
  }, [user, dataLoading, recurringTransactions]);

  useEffect(() => {
    let cancelled = false;
    getAllRates()
      .then((freshRates) => {
        if (!cancelled) setRates(freshRates);
      })
      .catch((error) => {
        console.error("Error fetching rates:", error);
      });
    return () => { cancelled = true; };
  }, []);

  // Apply theme class to DOM without triggering network writes on every user state change
  useEffect(() => {
    localStorage.setItem('cuentalo_theme', isDarkMode ? 'dark' : 'light');
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  const applyThemePreference = (nextDark: boolean) => {
    setIsDarkMode(nextDark);
    if (user) {
      dbService.updateUserSettings(user.id, { theme: nextDark ? 'dark' : 'light' }).catch(() => {});
    }
  };

  const toggleTheme = () => applyThemePreference(!isDarkMode);

  const handleLogout = async () => {
    try {
      await authService.signOut();
      navigate('/auth');
    } catch (error) {
      console.error('Error logging out:', error);
    }
  };

  const refreshAllUserData = async () => {
    if (!user) return;
    try {
      const userData = await dbService.getUserData(user.id);
      setTransactions(userData.transactions);
      setRecurringTransactions(userData.recurringTransactions || []);
      setWallets(userData.wallets || []);
    } catch (err) {
      console.error('Error syncing data after Dino action:', err);
    }
  };

  const handleCreateWallet = async (walletData: Partial<Wallet>) => {
    const created = await dbService.createWallet(walletData);
    setWallets(prev => [...prev, created]);
  };

  const handleUpdateWallet = async (walletId: string, updates: Partial<Wallet>) => {
    const updated = await dbService.updateWallet(walletId, updates);
    setWallets(prev => prev.map(w => w.id === walletId ? updated : w));
  };

  const handleDeleteWallet = async (walletId: string) => {
    await dbService.deleteWallet(walletId);
    setWallets(prev => prev.filter(w => w.id !== walletId));
  };

  // CRUD Operations
  const handleNewTransaction = async (analysis: ExpenseAnalysis & { walletId?: string | null }) => {
    const currentDate = getVenezuelaTodayYMD();
    if (analysis.is_invalid) {
      console.warn("Invalid command detected, ignoring:", analysis);
      throw new Error("Comando no reconocido como transacción financiera");
    }

    const { finalAmount: normalizedAmount, rateValue } = normalizeToUSD(
      analysis.amount,
      analysis.currency,
      analysis.rate_type || null,
      rates
    );

    let finalAmount = normalizedAmount;
    const originalAmount = analysis.amount;
    const originalCurrency = analysis.currency;
    const rateType = analysis.rate_type || null;

    if (!finalAmount || finalAmount <= 0) {
      finalAmount = 0.01;
    }

    let finalDate = (analysis.date || currentDate).split('T')[0];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(finalDate)) {
      finalDate = currentDate;
    }

    const resolvedWalletId = analysis.walletId ?? matchWalletByHint(wallets, analysis, null);
    const tempId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const newTransaction: Transaction = {
      id: tempId,
      description: (analysis.description || "Transacción").trim().substring(0, 100),
      amount: Number(finalAmount.toFixed(2)),
      category: analysis.category || "General",
      date: finalDate,
      type: analysis.type,
      originalAmount: originalCurrency === 'VES' ? originalAmount : (rateType && rateType !== 'bcv' ? originalAmount : undefined),
      originalCurrency: originalCurrency,
      rateType: rateType || undefined,
      rateValue: rateValue,
      walletId: resolvedWalletId || null,
      createdAt: new Date().toISOString()
    };

    // Optimistic Update: Add to state immediately
    setTransactions(prev => [newTransaction, ...prev]);

    // Await persistence so callers (VoiceInput) only show "Guardado" after MongoDB confirms it
    if (user) {
      try {
        const savedTx = await dbService.addUserTransaction(user.id, newTransaction);
        setTransactions(prev => {
          const withoutDupe = prev.filter(t => t.id !== savedTx.id || t.id === tempId);
          return withoutDupe.map(t => (t.id === tempId ? savedTx : t));
        });
      } catch (error) {
        console.error("Failed to save transaction:", error);
        setTransactions(prev => prev.filter(t => t.id !== tempId));
        throw error;
      }
    }

    return;
  };

  const handleAddCalculatorTransaction = (data: {
    amount: number;
    type: 'expense' | 'income';
    description: string;
    currency: 'USD' | 'VES' | 'EUR';
  }) => {
    const isEuro = data.currency === 'EUR';
    const normalizedCurrency: 'USD' | 'VES' = data.currency === 'VES' ? 'VES' : 'USD';
    handleNewTransaction({
      amount: data.amount,
      type: data.type,
      description: data.description,
      category: 'General',
      currency: normalizedCurrency,
      rate_type: isEuro ? 'euro' : null,
      date: getVenezuelaTodayYMD(),
      is_invalid: false,
    });
  };

  const handleUpdateTransaction = async (updated: Transaction) => {
    setIsEditing(false);
    setCurrentTransaction(null);

    if (!updated.id) {
      await handleNewTransaction({
        amount: updated.amount,
        currency: updated.originalCurrency || 'USD',
        category: updated.category || 'Otros',
        description: updated.description || 'Transacción',
        date: updated.date || getVenezuelaTodayYMD(),
        type: updated.type,
        rate_type: updated.rateType || null,
        walletId: updated.walletId || null,
        is_invalid: false,
      });
      return;
    }

    setTransactions(prev => prev.map(t => t.id === updated.id ? updated : t));

    if (user) {
      try {
        await dbService.updateUserTransaction(user.id, updated.id, updated);
      } catch (error) {
        console.error("Failed to update transaction remotely:", error);
      }
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    setTransactions(prev => prev.filter(t => t.id !== id));
    setIsEditing(false);
    setCurrentTransaction(null);

    if (user) {
      try {
        await dbService.deleteUserTransaction(user.id, id);
      } catch (error) {
        console.error("Failed to delete transaction remotely:", error);
      }
    }
  };

  const openEditModal = (t: Transaction) => {
    setCurrentTransaction(t);
    setIsEditing(true);
  };

  const handleVoiceExpense = async (analysis: ExpenseAnalysis & { walletId?: string | null }) => {
    const text = (analysis.description || "").toLowerCase();
    const isExplicitPayment = text.includes('pagué') || text.includes('pague') || text.includes('pagado') || text.includes('pago');
    const hasNoAmount = !analysis.amount || analysis.amount <= 0;

    // Only pull recurring amount when the user omitted the amount (never overwrite a spoken amount!)
    if (hasNoAmount) {
      const searchTerms = [
        analysis.category?.toLowerCase(),
        analysis.description?.toLowerCase(),
        (text.includes('internet') || text.includes('wifi') || text.includes('net') || text.includes('inter')) ? 'internet' : null,
        (text.includes('residencia') || text.includes('alquiler') || text.includes('vivienda') || text.includes('casa') || text.includes('arriendo')) ? 'vivienda' : null,
        (text.includes('luz') || text.includes('electricidad') || text.includes('corriente')) ? 'luz' : null,
        (text.includes('agua')) ? 'agua' : null,
        (text.includes('comida') || text.includes('mercado') || text.includes('super') || text.includes('viveres')) ? 'alimentos' : null,
      ].filter(Boolean) as string[];

      const budgetItem = recurringTransactions.find(r =>
        searchTerms.some(term => {
          const rName = r.name.toLowerCase();
          return rName.includes(term) || term.includes(rName);
        })
      );

      if (budgetItem) {
        analysis.amount = budgetItem.amount;
        analysis.type = 'expense';
        analysis.category = budgetItem.category || budgetItem.name;
        analysis.is_invalid = false;
        analysis.currency = 'USD';

        if (isExplicitPayment || text.length < 15) {
          analysis.description = `Pago de ${budgetItem.name}`;
        }
      }
    }

    await handleNewTransaction(analysis);
  };

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden overscroll-none font-sans text-gray-900 dark:text-gray-100 cuentalo-page-bg">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        className="relative z-10 w-full h-full flex flex-col"
      >
        <div className="absolute inset-0 w-full h-full flex flex-col z-10">
          <Dashboard
            transactions={transactions}
            wallets={wallets}
            onCreateWallet={handleCreateWallet}
            onUpdateWallet={handleUpdateWallet}
            onDeleteWallet={handleDeleteWallet}
            onEditTransaction={openEditModal}
            isDarkMode={isDarkMode}
            toggleTheme={toggleTheme}
            rates={rates}
            onProfileClick={() => setShowProfile(true)}
            onSubscriptionsClick={() => { setSubscriptionModalTab('expense'); setShowSubscriptions(true); }}
            onFixedIncomeClick={() => { setSubscriptionModalTab('income'); setShowSubscriptions(true); }}
            onCalculatorClick={() => setShowCalculator(true)}
            onRatesClick={() => setShowRates(true)}
            loading={dataLoading}
            userId={user?.id}
            userName={user?.name}
            userPhotoUrl={user?.photoURL || (user as any)?.picture || ''}
            hideBottomNav={isHoldingMic || isSetupOpen}
            tourActive={showTour || isSetupOpen}
            recurringItems={recurringTransactions}
            onUpdateRecurring={(items) => {
              setRecurringTransactions(items);
              if (user) dbService.updateUserRecurringTransactions(user.id, items);
            }}
            onDinoDataMutated={refreshAllUserData}
            onAddCalculatorTransaction={handleAddCalculatorTransaction}
          />
        </div>

        {/* Mount calculator modal only when open to avoid idle background polling */}
        {showCalculator && (
          <CurrencyConverterModal
            isOpen={showCalculator}
            onClose={() => setShowCalculator(false)}
            onAddTransaction={handleAddCalculatorTransaction}
          />
        )}

        {/* Voice Interaction Layer (hidden while initial account setup wizard is active) */}
        {!isSetupOpen && (
          <motion.div
            initial={{ opacity: 0, filter: 'blur(10px)' }}
            animate={{ opacity: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, filter: 'blur(10px)' }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-50 pointer-events-none"
          >
            <VoiceInput
              onExpenseAdded={handleVoiceExpense}
              wallets={wallets}
              onMicHoldChange={setIsHoldingMic}
              onRequestEdit={(data) => {
                setCurrentTransaction({
                  id: '',
                  amount: data.amount,
                  type: data.type,
                  category: data.category || 'Otros',
                  description: data.description || '',
                  date: data.date || getVenezuelaTodayYMD(),
                  originalCurrency: data.currency || 'USD',
                  rateType: data.rate_type || undefined,
                  walletId: data.walletId || matchWalletByHint(wallets, data)
                });
                setIsEditing(true);
              }}
            />
          </motion.div>
        )}

        <OnboardingTour
          isActive={showTour && !isSetupOpen}
          onComplete={handleTourComplete}
          userName={user?.name?.split(' ')[0] || 'Amigo'}
        />

        <AnimatePresence>
          {isSetupOpen && user && (
            <AccountSetupWizard
              user={user}
              rates={rates}
              isDarkMode={isDarkMode}
              onSetDarkMode={applyThemePreference}
              onComplete={handleInitialSetupComplete}
              onClose={showManualSetup && !needsInitialSetup ? () => setShowManualSetup(false) : undefined}
            />
          )}
        </AnimatePresence>

        {/* Modals & Drawers */}
        <EditModal
          isOpen={isEditing}
          transaction={currentTransaction}
          wallets={wallets}
          onClose={() => setIsEditing(false)}
          onSave={handleUpdateTransaction}
          onDelete={handleDeleteTransaction}
        />

        <ProfileDrawer
          isOpen={showProfile}
          onClose={() => setShowProfile(false)}
          user={user}
          onLogout={handleLogout}
          onSubscriptionsClick={() => { setSubscriptionModalTab('expense'); setShowSubscriptions(true); }}
          onFixedIncomeClick={() => { setSubscriptionModalTab('income'); setShowSubscriptions(true); }}
          onRatesClick={() => setShowRates(true)}
          onCalculatorClick={() => setShowCalculator(true)}
          isDarkMode={isDarkMode}
          toggleTheme={toggleTheme}
          onHelpClick={() => setShowTour(true)}
          onSetupPreviewClick={() => setShowManualSetup(true)}
        />

        <SubscriptionsModal
          isOpen={showSubscriptions}
          onClose={() => setShowSubscriptions(false)}
          initialTab={subscriptionModalTab}
          recurringItems={recurringTransactions}
          onUpdate={(items) => {
            setRecurringTransactions(items);
            if (user) dbService.updateUserRecurringTransactions(user.id, items);
          }}
        />

        <AnimatePresence>
          {showRates && (
            <>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/70 z-50 backdrop-blur-sm" onClick={() => setShowRates(false)} />
              <motion.div initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }} transition={{ duration: 0.2 }} className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 pointer-events-none">
                <div className="bg-white dark:bg-[#161619] p-6 rounded-[28px] w-full max-w-sm pointer-events-auto shadow-2xl border border-neutral-200/70 dark:border-white/[0.08]">
                  <div className="flex items-center justify-between mb-5">
                    <div>
                      <h3 className="font-bold text-lg text-neutral-950 dark:text-white tracking-tight">Tasas del día</h3>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">Referencia actual en Bolívares</p>
                    </div>
                    {rates.bcv > 0 && rates.usdt > 0 && (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-neutral-100 dark:bg-white/[0.06] text-neutral-700 dark:text-neutral-300 tabular-nums">
                        Brecha {(((rates.usdt - rates.bcv) / rates.bcv) * 100).toFixed(1)}%
                      </span>
                    )}
                  </div>
                  <div className="space-y-2 tabular-nums">
                    <div className="flex justify-between items-center px-4 py-3.5 bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-100 dark:border-white/[0.05] rounded-2xl">
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-full bg-neutral-200/80 dark:bg-white/[0.08] text-neutral-900 dark:text-white text-xs font-bold flex items-center justify-center">$</span>
                        <span className="text-sm font-medium text-neutral-600 dark:text-neutral-300">Dólar BCV</span>
                      </div>
                      <span className="text-base font-bold text-neutral-950 dark:text-white">{rates.bcv.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs</span>
                    </div>
                    <div className="flex justify-between items-center px-4 py-3.5 bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-100 dark:border-white/[0.05] rounded-2xl">
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-full bg-neutral-200/80 dark:bg-white/[0.08] text-neutral-900 dark:text-white text-xs font-bold flex items-center justify-center">€</span>
                        <span className="text-sm font-medium text-neutral-600 dark:text-neutral-300">Euro BCV</span>
                      </div>
                      <span className="text-base font-bold text-neutral-950 dark:text-white">{rates.euro.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs</span>
                    </div>
                    <div className="flex justify-between items-center px-4 py-3.5 bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-100 dark:border-white/[0.05] rounded-2xl">
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-full bg-emerald-500/15 text-emerald-500 text-xs font-bold flex items-center justify-center">₮</span>
                        <span className="text-sm font-medium text-neutral-600 dark:text-neutral-300">USDT P2P</span>
                      </div>
                      <span className="text-base font-bold text-neutral-950 dark:text-white">{rates.usdt.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs</span>
                    </div>
                  </div>
                  <button onClick={() => setShowRates(false)} className="mt-5 w-full py-3 bg-neutral-900 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 rounded-2xl text-sm font-semibold transition-colors">Listo</button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};

export default DashboardPage;
