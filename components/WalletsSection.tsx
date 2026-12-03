import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Wallet, WalletType, Currency, Transaction } from '../types';
import {
  Landmark,
  Banknote,
  Bitcoin,
  Plus,
  X,
  Trash2,
  Check,
  Layers,
  ChevronDown,
  ChevronRight,
  Search,
} from 'lucide-react';
import {
  searchInstitutions,
  getPopularInstitutions,
  findInstitution,
  formatWalletBalance,
  VENEZUELA_BANKS,
  CRYPTO_PLATFORMS,
  InstitutionPreset,
} from '../utils/institutions';
import InstitutionLogo from './InstitutionLogo';
import { computeWalletNativeBalance } from '../utils/financeUtils';

interface WalletsSectionProps {
  wallets: Wallet[];
  transactions?: Transaction[];
  bcvRate?: number;
  selectedWalletId: string | null;
  onSelectWallet: (walletId: string | null) => void;
  onCreateWallet: (wallet: Partial<Wallet>) => Promise<void>;
  onUpdateWallet: (id: string, updates: Partial<Wallet>) => Promise<void>;
  onDeleteWallet: (id: string) => Promise<void>;
  variant?: 'bar' | 'dropdown' | 'cards';
  hideBalances?: boolean;
}

type ActiveWalletCategory = 'bank' | 'crypto' | 'cash';

const normalizeCategory = (t?: WalletType): ActiveWalletCategory => {
  if (t === 'crypto') return 'crypto';
  if (t === 'cash') return 'cash';
  return 'bank';
};

const WalletsSection: React.FC<WalletsSectionProps> = ({
  wallets,
  transactions,
  bcvRate,
  selectedWalletId,
  onSelectWallet,
  onCreateWallet,
  onUpdateWallet,
  onDeleteWallet,
  variant = 'bar',
  hideBalances = false,
}) => {
  const walletBalances = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of wallets) {
      if (!transactions) {
        map.set(w.id, typeof w.currentBalance === 'number' ? w.currentBalance : w.initialBalance || 0);
      } else {
        map.set(w.id, computeWalletNativeBalance(w, transactions, bcvRate));
      }
    }
    return map;
  }, [wallets, transactions, bcvRate]);

  const getWalletBalance = (w: Wallet) => walletBalances.get(w.id) ?? (w.initialBalance || 0);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const cardsCarouselRef = useRef<HTMLDivElement>(null);
  const prevWalletCountRef = useRef<number>(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [manageModalOpen, setManageModalOpen] = useState(false);

  // Create / Edit form state
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);
  const [type, setType] = useState<ActiveWalletCategory>('bank');
  const [searchQuery, setSearchQuery] = useState('');
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<Currency>('VES');
  const [initialBalance, setInitialBalance] = useState('');
  const [institutionCode, setInstitutionCode] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (variant !== 'cards') return;
    // Prevent browser scroll anchoring from shifting left edge when wallets hydrate before the "+ Nueva cuenta" card
    if (prevWalletCountRef.current === 0 && wallets.length > 0 && cardsCarouselRef.current) {
      cardsCarouselRef.current.scrollLeft = 0;
    }
    prevWalletCountRef.current = wallets.length;
  }, [wallets.length, variant]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [dropdownOpen]);

  const filteredInstitutions = useMemo(() => {
    if (type === 'cash') return [];
    if (!searchQuery.trim()) {
      return getPopularInstitutions(type, institutionCode);
    }
    return searchInstitutions(type, searchQuery);
  }, [type, searchQuery, institutionCode]);

  const activeWallet = wallets.find((w) => w.id === selectedWalletId) || null;

  const openCreateModal = () => {
    setEditingWallet(null);
    setType('bank');
    setSearchQuery('');
    setName('');
    setCurrency('VES');
    setInitialBalance('');
    setInstitutionCode(null);
    setModalOpen(true);
  };

  const openEditModal = (wallet: Wallet, e: React.MouseEvent) => {
    e.stopPropagation();
    const cat = normalizeCategory(wallet.type);
    const matched = findInstitution(wallet.institutionCode, wallet.name);
    setEditingWallet(wallet);
    setType(cat);
    setSearchQuery('');
    setName(wallet.name);
    setCurrency(cat === 'crypto' ? 'USD' : wallet.currency);
    setInitialBalance(wallet.initialBalance ? String(wallet.initialBalance) : '');
    setInstitutionCode(wallet.institutionCode || matched?.code || null);
    setModalOpen(true);
  };

  const handleCategoryChange = (nextType: ActiveWalletCategory) => {
    setType(nextType);
    setSearchQuery('');
    if (nextType === 'crypto') {
      setCurrency('USD');
      if (!editingWallet) {
        setInstitutionCode(null);
        setName('');
      }
    } else if (nextType === 'cash') {
      setInstitutionCode(null);
      if (!editingWallet) {
        setCurrency('VES');
        setName('Efectivo Bs');
      }
    } else {
      if (!editingWallet) {
        setCurrency('VES');
        setInstitutionCode(null);
        setName('');
      }
    }
  };

  const handleSelectInstitution = (preset: InstitutionPreset) => {
    setInstitutionCode(preset.code);
    setName(preset.name);
    setCurrency(preset.category === 'crypto' ? 'USD' : preset.defaultCurrency);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    try {
      const parsedBalance = parseFloat(initialBalance.replace(',', '.')) || 0;
      const finalCurrency: Currency = type === 'crypto' ? 'USD' : currency;
      const resolvedInstitutionCode =
        type === 'cash'
          ? finalCurrency === 'VES'
            ? 'cash_ves'
            : 'cash_usd'
          : institutionCode || findInstitution(null, name.trim())?.code || null;
      const payload: Partial<Wallet> = {
        name: name.trim(),
        currency: finalCurrency,
        type,
        initialBalance: parsedBalance,
        color: '#18181B',
        icon: type === 'crypto' ? 'bitcoin' : type === 'cash' ? 'banknote' : 'landmark',
        institutionCode: resolvedInstitutionCode,
      };

      if (editingWallet) {
        await onUpdateWallet(editingWallet.id, payload);
      } else {
        await onCreateWallet(payload);
      }
      setModalOpen(false);
    } catch (error) {
      console.error('Error guardando cuenta:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editingWallet || submitting) return;
    setSubmitting(true);
    try {
      await onDeleteWallet(editingWallet.id);
      if (selectedWalletId === editingWallet.id) {
        onSelectWallet(null);
      }
      setModalOpen(false);
    } catch (error) {
      console.error('Error eliminando cuenta:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const getCurrencySubtitle = (w: Wallet) => {
    if (w.type === 'crypto') return 'USDT';
    return w.currency === 'VES' ? 'Bolívares' : 'Dólares';
  };

  return (
    <>
      {variant === 'dropdown' ? (
        <div
          ref={dropdownRef}
          className="relative"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setDropdownOpen((v) => !v)}
            aria-label={activeWallet ? `Cuenta: ${activeWallet.name}` : 'Cuentas'}
            title={activeWallet ? activeWallet.name : 'Todas las cuentas'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-neutral-200/75 dark:bg-[#1C1C20] text-neutral-800 dark:text-neutral-200 border border-neutral-300/50 dark:border-white/[0.08] hover:border-neutral-400 dark:hover:border-white/20 transition-all"
          >
            {activeWallet ? (
              <InstitutionLogo
                institutionCode={activeWallet.institutionCode}
                name={activeWallet.name}
                type={activeWallet.type}
                size="xs"
              />
            ) : (
              <span className="w-6 h-6 flex items-center justify-center shrink-0">
                <Layers size={16} className="text-neutral-700 dark:text-neutral-200" />
              </span>
            )}
            <ChevronDown
              size={14}
              className={`text-neutral-500 transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : ''}`}
            />
          </button>

          <AnimatePresence>
            {dropdownOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.97 }}
                transition={{ duration: 0.16 }}
                className="absolute right-0 top-full mt-2 w-64 rounded-2xl bg-white dark:bg-[#1C1C20] border border-neutral-200/80 dark:border-white/10 shadow-2xl z-[60] overflow-hidden"
              >
                <div className="p-1.5 max-h-72 overflow-y-auto space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectWallet(null);
                      setDropdownOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                      selectedWalletId === null
                        ? 'bg-neutral-100 dark:bg-white/10 text-neutral-950 dark:text-white'
                        : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Layers size={15} className="text-neutral-500 dark:text-neutral-400" />
                      <span>Todas las cuentas</span>
                    </div>
                    {selectedWalletId === null && <Check size={14} className="text-neutral-900 dark:text-white" />}
                  </button>

                  {wallets.map((w) => {
                    const isSelected = selectedWalletId === w.id;
                    const liveBalance = getWalletBalance(w);
                    return (
                      <div
                        key={w.id}
                        onClick={() => {
                          onSelectWallet(isSelected ? null : w.id);
                          setDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-neutral-100 dark:bg-white/10 text-neutral-950 dark:text-white'
                            : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-white/[0.05]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <InstitutionLogo
                            institutionCode={w.institutionCode}
                            name={w.name}
                            type={w.type}
                            size="sm"
                          />
                          <div className="min-w-0 text-left">
                            <div className="text-xs font-semibold truncate">{w.name}</div>
                            <div className="text-[10px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                              {formatWalletBalance(liveBalance, w.currency, w.type)}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center shrink-0 ml-2">
                          {isSelected && <Check size={14} className="text-neutral-900 dark:text-white" />}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="p-1.5 border-t border-neutral-100 dark:border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      openCreateModal();
                    }}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 hover:opacity-90 transition-opacity"
                  >
                    <Plus size={14} />
                    <span>Nueva cuenta</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : variant === 'cards' ? (
        <div
          className="w-full min-w-0"
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <div className="mb-3 px-1 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setManageModalOpen(true)}
              className="inline-flex items-center gap-1 group text-left"
            >
              <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">Cuentas</h2>
              <ChevronRight size={16} className="text-neutral-400 group-hover:translate-x-0.5 transition-transform mt-[1px]" />
            </button>
            {selectedWalletId && (
              <button
                type="button"
                onClick={() => onSelectWallet(null)}
                className="text-xs font-medium text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors"
              >
                Ver todas
              </button>
            )}
          </div>

          <div
            ref={cardsCarouselRef}
            className="flex gap-3.5 overflow-x-auto overflow-y-hidden touch-pan-x no-scrollbar -mx-6 px-7 scroll-pl-7 pb-3 snap-x snap-proximity"
            style={{ scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch', overflowAnchor: 'none' }}
          >
            {wallets.map((w) => {
              const isSelected = selectedWalletId === w.id;
              const liveBalance = getWalletBalance(w);
              const formattedBalance = hideBalances
                ? '••••'
                : formatWalletBalance(liveBalance, w.currency, w.type);

              return (
                <div
                  key={w.id}
                  onClick={() => onSelectWallet(isSelected ? null : w.id)}
                  className={`w-48 h-48 sm:w-52 sm:h-52 shrink-0 snap-start rounded-[28px] p-5 flex flex-col justify-between cursor-pointer transition-[border-color,box-shadow] duration-150 border cuentalo-card-bg text-neutral-950 dark:text-white ${
                    isSelected
                      ? 'border-neutral-900 dark:border-white/50 ring-1 ring-neutral-900/15 dark:ring-white/20'
                      : 'border-neutral-200/70 dark:border-white/[0.07] hover:border-neutral-300 dark:hover:border-white/15'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <InstitutionLogo
                      institutionCode={w.institutionCode}
                      name={w.name}
                      type={w.type}
                      size="lg"
                    />
                    {isSelected && (
                      <span className="w-6 h-6 rounded-full bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 flex items-center justify-center shrink-0">
                        <Check size={13} strokeWidth={2.6} />
                      </span>
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="text-base font-semibold truncate">{w.name}</div>
                    <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {getCurrencySubtitle(w)}
                    </div>
                    <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums truncate mt-2">
                      {formattedBalance}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Add new account square card */}
            <button
              type="button"
              onClick={openCreateModal}
              className="w-48 h-48 sm:w-52 sm:h-52 shrink-0 snap-start rounded-[28px] border border-dashed border-neutral-300 dark:border-white/15 flex flex-col items-center justify-center gap-2.5 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:border-neutral-500 dark:hover:border-white/30 hover:bg-neutral-100/50 dark:hover:bg-white/[0.03] transition-all"
            >
              <div className="w-11 h-11 rounded-2xl bg-neutral-200/70 dark:bg-white/[0.06] flex items-center justify-center">
                <Plus size={22} />
              </div>
              <span className="text-sm font-semibold">Nueva cuenta</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          className="w-full mb-3 px-1"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 pt-0.5">
            <button
              type="button"
              onClick={() => onSelectWallet(null)}
              className={`shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-bold transition-all border ${
                selectedWalletId === null
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-transparent'
                  : 'bg-white dark:bg-[#18181B] text-neutral-600 dark:text-neutral-300 border-neutral-200/80 dark:border-white/10'
              }`}
            >
              <Layers size={14} />
              <span>Todas</span>
            </button>

            {wallets.map((w) => {
              const isSelected = selectedWalletId === w.id;
              const liveBalance = getWalletBalance(w);
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onSelectWallet(isSelected ? null : w.id)}
                  className={`shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-2xl border transition-all ${
                    isSelected
                      ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-transparent'
                      : 'bg-white dark:bg-[#18181B] text-neutral-900 dark:text-white border-neutral-200/80 dark:border-white/10'
                  }`}
                >
                  <InstitutionLogo
                    institutionCode={w.institutionCode}
                    name={w.name}
                    type={w.type}
                    size="xs"
                  />
                  <div className="text-left leading-tight">
                    <div className="text-xs font-bold">{w.name}</div>
                    <div className="text-[10px] opacity-70 tabular-nums">
                      {formatWalletBalance(liveBalance, w.currency, w.type)}
                    </div>
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={openCreateModal}
              className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-bold bg-neutral-200/70 dark:bg-white/[0.08] text-neutral-900 dark:text-white border border-transparent"
            >
              <Plus size={14} />
              <span>Nueva cuenta</span>
            </button>
          </div>
        </div>
      )}

      {/* Manage / Settings Modal for Accounts */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {manageModalOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[115] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-md"
                onClick={() => setManageModalOpen(false)}
              >
                <motion.div
                  initial={{ y: 28, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 28, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full sm:max-w-md bg-white dark:bg-[#161619] rounded-t-[32px] sm:rounded-[32px] border border-neutral-200/80 dark:border-white/10 shadow-2xl p-6 max-h-[85vh] flex flex-col"
                >
                  <div className="flex items-center justify-between mb-5">
                    <div>
                      <h3 className="text-lg font-bold text-neutral-950 dark:text-white tracking-tight">
                        Configuración de cuentas
                      </h3>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                        Edita, elimina o crea tus cuentas y billeteras
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setManageModalOpen(false)}
                      aria-label="Cerrar"
                      className="p-2 rounded-full bg-neutral-100 dark:bg-white/[0.07] text-neutral-500 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-white/[0.14] transition-colors"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
                    {wallets.length === 0 ? (
                      <p className="text-center py-10 text-sm text-neutral-500 dark:text-neutral-400">
                        Aún no tienes cuentas registradas.
                      </p>
                    ) : (
                      wallets.map((w) => {
                        const liveBalance = getWalletBalance(w);
                        return (
                          <div
                            key={w.id}
                            onClick={(e) => openEditModal(w, e)}
                            className="flex items-center justify-between p-3.5 rounded-2xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/60 dark:border-white/[0.06] hover:border-neutral-300 dark:hover:border-white/15 cursor-pointer transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <InstitutionLogo
                                institutionCode={w.institutionCode}
                                name={w.name}
                                type={w.type}
                                size="md"
                              />
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-neutral-950 dark:text-white truncate">
                                  {w.name}
                                </div>
                                <div className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums mt-0.5">
                                  {formatWalletBalance(liveBalance, w.currency, w.type)}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0 ml-2 text-neutral-400">
                              <span className="text-xs font-medium">Editar</span>
                              <ChevronRight size={15} />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openCreateModal()}
                    className="mt-5 w-full py-3.5 rounded-2xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    <Plus size={16} />
                    <span>Nueva cuenta</span>
                  </button>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Redesigned Monochrome Create / Edit Account Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {modalOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-md"
                onClick={() => setModalOpen(false)}
              >
                <motion.div
                  initial={{ y: 28, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 28, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-white dark:bg-[#161619] w-full sm:max-w-md h-[84vh] sm:h-[640px] max-h-[90vh] rounded-t-[32px] sm:rounded-[32px] shadow-2xl border border-neutral-200/80 dark:border-white/10 p-6 flex flex-col overflow-hidden"
                >
                  {/* Modal Header */}
                  <div className="flex items-center justify-between mb-4 shrink-0">
                    <div>
                      <h3 className="text-lg font-bold text-neutral-950 dark:text-white tracking-tight">
                        {editingWallet ? 'Editar cuenta' : 'Nueva cuenta'}
                      </h3>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                        Elige el tipo y busca tu banco o plataforma
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      aria-label="Cerrar"
                      className="p-2 rounded-full bg-neutral-100 dark:bg-white/[0.07] text-neutral-500 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-white/[0.14] transition-colors"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {/* 1. Account Type Segmented Selector AT THE TOP (Banco / Crypto / Efectivo — NO Digital) */}
                  <div className="bg-neutral-100 dark:bg-[#222226] p-1 rounded-2xl grid grid-cols-3 gap-1 mb-4 shrink-0">
                    {(
                      [
                        { id: 'bank', label: 'Banco', icon: Landmark },
                        { id: 'crypto', label: 'Crypto', icon: Bitcoin },
                        { id: 'cash', label: 'Efectivo', icon: Banknote },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = type === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleCategoryChange(opt.id)}
                          className={`py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                            active
                              ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-sm'
                              : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                          }`}
                        >
                          <Icon size={14} strokeWidth={2.2} />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col gap-4 overflow-y-auto scrollable-list pr-0.5">
                    {/* 2. Searchable Official Institution Picker (Bank or Crypto) */}
                    {type !== 'cash' ? (
                      <div className="space-y-2.5">
                        <div className="relative">
                          <Search
                            size={15}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
                          />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={
                              type === 'crypto'
                                ? 'Buscar crypto (Binance, Bybit, El Dorado...)'
                                : 'Buscar banco o código (Banesco, 0102, Zelle...)'
                            }
                            className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-neutral-100/90 dark:bg-[#1E1E22] border border-neutral-200/70 dark:border-white/[0.08] focus:border-neutral-400 dark:focus:border-white/25 text-xs text-neutral-950 dark:text-white placeholder:text-neutral-400 outline-none transition-colors"
                          />
                          {searchQuery && (
                            <button
                              type="button"
                              onClick={() => setSearchQuery('')}
                              aria-label="Limpiar búsqueda"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-white"
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>

                        <div className="flex items-center justify-between px-0.5">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                            {searchQuery.trim() ? 'Resultados' : 'Más utilizados'}
                          </span>
                          {!searchQuery.trim() && (
                            <span className="text-[10px] text-neutral-400 dark:text-neutral-500">
                              Usa el buscador ({type === 'crypto' ? CRYPTO_PLATFORMS.length : VENEZUELA_BANKS.length} disponibles)
                            </span>
                          )}
                        </div>

                        <div className="max-h-48 overflow-y-auto scrollable-list grid grid-cols-2 gap-2 pr-0.5">
                          {filteredInstitutions.length === 0 ? (
                            <div className="col-span-2 py-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
                              Sin coincidencias. Puedes escribir el nombre abajo.
                            </div>
                          ) : (
                            filteredInstitutions.map((preset) => {
                              const selected = institutionCode === preset.code;
                              return (
                                <button
                                  key={preset.code}
                                  type="button"
                                  onClick={() => handleSelectInstitution(preset)}
                                  className={`flex items-center gap-2.5 p-2.5 rounded-2xl border text-left transition-all ${
                                    selected
                                      ? 'bg-neutral-950/5 dark:bg-white/10 border-neutral-900 dark:border-white/60'
                                      : 'bg-neutral-50 dark:bg-[#1E1E22] border-neutral-200/70 dark:border-white/[0.06] hover:border-neutral-400 dark:hover:border-white/20'
                                  }`}
                                >
                                  <InstitutionLogo preset={preset} size="sm" />
                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs font-semibold text-neutral-950 dark:text-white truncate">
                                      {preset.shortName || preset.name}
                                    </div>
                                    <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                                      {preset.category === 'crypto'
                                        ? 'USDT'
                                        : preset.bankCode
                                          ? `${preset.bankCode} · ${preset.defaultCurrency}`
                                          : preset.defaultCurrency}
                                    </div>
                                  </div>
                                  {selected && (
                                    <Check size={14} className="text-neutral-950 dark:text-white shrink-0" strokeWidth={2.5} />
                                  )}
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    ) : (
                      /* Cash Quick Presets */
                      <div className="grid grid-cols-2 gap-2.5">
                        {[
                          { label: 'Efectivo Bs', cur: 'VES' as Currency, sub: 'Bolívares físicos' },
                          { label: 'Efectivo USD', cur: 'USD' as Currency, sub: 'Dólares en mano' },
                        ].map((opt) => {
                          const active = currency === opt.cur;
                          return (
                            <button
                              key={opt.cur}
                              type="button"
                              onClick={() => {
                                setCurrency(opt.cur);
                                setName(opt.label);
                              }}
                              className={`p-3.5 rounded-2xl border text-left transition-all flex items-center gap-3 ${
                                active
                                  ? 'bg-neutral-950/5 dark:bg-white/10 border-neutral-900 dark:border-white/60'
                                  : 'bg-neutral-50 dark:bg-[#1E1E22] border-neutral-200/70 dark:border-white/[0.06] hover:border-neutral-400 dark:hover:border-white/20'
                              }`}
                            >
                              <div className="w-9 h-9 rounded-xl bg-neutral-200/80 dark:bg-white/[0.08] flex items-center justify-center text-neutral-900 dark:text-white shrink-0">
                                <Banknote size={17} />
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-neutral-950 dark:text-white truncate">{opt.label}</div>
                                <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">{opt.sub}</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* 3. Account Name */}
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                        Nombre de la cuenta
                      </label>
                      <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/80 dark:border-white/[0.08] focus-within:border-neutral-400 dark:focus-within:border-white/25 transition-colors">
                        <InstitutionLogo
                          institutionCode={institutionCode}
                          name={name}
                          type={type}
                          size="sm"
                        />
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder={
                            type === 'crypto'
                              ? 'Ej: Binance P2P, El Dorado...'
                              : type === 'cash'
                                ? 'Ej: Efectivo USD, Efectivo Bs...'
                                : 'Ej: Banco de Venezuela, Banesco...'
                          }
                          className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-neutral-950 dark:text-white placeholder:text-neutral-400 outline-none py-1"
                        />
                      </div>
                    </div>

                    {/* 4. Currency + Initial Balance (Crypto locked to USDT) */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                          Moneda
                        </label>
                        {type === 'crypto' ? (
                          <div className="h-[42px] px-3.5 rounded-xl bg-neutral-100 dark:bg-[#1E1E22] border border-neutral-200/70 dark:border-white/[0.08] flex items-center justify-between text-xs font-bold text-neutral-950 dark:text-white">
                            <span>USDT</span>
                            <span className="text-[10px] font-medium text-neutral-500">Tether</span>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-1 p-1 h-[42px] rounded-xl bg-neutral-100 dark:bg-[#222226]">
                            {(['VES', 'USD'] as Currency[]).map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setCurrency(c)}
                                className={`rounded-lg text-xs font-bold transition-all ${
                                  currency === c
                                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-sm'
                                    : 'text-neutral-500 dark:text-neutral-400'
                                }`}
                              >
                                {c === 'VES' ? 'Bs' : 'USD'}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                          Saldo ({type === 'crypto' ? 'USDT' : currency === 'VES' ? 'Bs' : 'USD'})
                        </label>
                        <input
                          type="number"
                          step="any"
                          inputMode="decimal"
                          value={initialBalance}
                          onChange={(e) => setInitialBalance(e.target.value)}
                          placeholder="0.00"
                          className="w-full h-[42px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/80 dark:border-white/[0.08] focus:border-neutral-400 dark:focus:border-white/25 text-sm font-bold text-neutral-950 dark:text-white tabular-nums outline-none transition-colors"
                        />
                      </div>
                    </div>

                    {/* Footer Submit / Delete */}
                    <div className="flex items-center gap-2.5 pt-2 mt-auto">
                      {editingWallet && (
                        <button
                          type="button"
                          onClick={handleDelete}
                          disabled={submitting}
                          className="p-3.5 rounded-2xl bg-neutral-100 dark:bg-[#1E1E22] border border-neutral-200/80 dark:border-white/[0.08] text-rose-500 hover:bg-rose-500/10 hover:border-rose-500/30 transition-colors"
                          title="Eliminar cuenta"
                          aria-label="Eliminar cuenta"
                        >
                          <Trash2 size={18} />
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={submitting || !name.trim()}
                        className="flex-1 py-3.5 rounded-2xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 font-semibold text-sm transition-colors disabled:opacity-40"
                      >
                        {submitting
                          ? 'Guardando...'
                          : editingWallet
                            ? 'Guardar cambios'
                            : 'Crear cuenta'}
                      </button>
                    </div>
                  </form>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};

export default WalletsSection;
