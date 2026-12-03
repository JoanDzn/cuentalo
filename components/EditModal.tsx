import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Transaction, Wallet } from '../types';
import { X, Trash2, Save, Wallet as WalletIcon } from 'lucide-react';
import InstitutionLogo from './InstitutionLogo';

interface EditModalProps {
  transaction: Transaction | null;
  wallets?: Wallet[];
  isOpen: boolean;
  onClose: () => void;
  onSave: (updated: Transaction) => void;
  onDelete: (id: string) => void;
}

const EditModal: React.FC<EditModalProps> = ({ transaction, wallets = [], isOpen, onClose, onSave, onDelete }) => {
  const [formData, setFormData] = useState<Transaction | null>(null);

  useEffect(() => {
    if (transaction) {
      setFormData({ ...transaction });
    }
  }, [transaction]);

  if (!isOpen || !formData || typeof document === 'undefined') return null;

  const isDraftVes = !formData.id && formData.originalCurrency === 'VES';
  const amountLabel = isDraftVes ? 'Monto (Bs)' : 'Monto (USD)';

  const handleAmountChange = (rawValue: string) => {
    const nextAmount = parseFloat(rawValue) || 0;
    setFormData((prev) => {
      if (!prev) return prev;
      // Keep originalAmount synchronized when editing persisted VES transactions so VES wallets stay accurate
      if (prev.id && prev.originalCurrency === 'VES') {
        const nextOriginalAmount = prev.rateValue && prev.rateValue > 0
          ? Number((nextAmount * prev.rateValue).toFixed(2))
          : undefined;
        return { ...prev, amount: nextAmount, originalAmount: nextOriginalAmount };
      }
      return { ...prev, amount: nextAmount };
    });
  };

  const canSave = Number.isFinite(formData.amount) && formData.amount > 0 && formData.description.trim().length > 0;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-[#161619] border border-neutral-200/80 dark:border-white/10 w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] shadow-2xl p-6 transition-all animate-fade-in"
      >
        <div className="flex justify-between items-center mb-5">
          <h2 className="text-lg font-bold text-neutral-950 dark:text-white tracking-tight">
            {formData.id ? 'Editar Transacción' : 'Revisar Transacción'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-2 bg-neutral-100 dark:bg-white/[0.07] hover:bg-neutral-200 dark:hover:bg-white/[0.14] rounded-full transition-colors text-neutral-500 dark:text-neutral-300"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5 uppercase tracking-wider">
              {amountLabel}
            </label>
            <input
              type="number"
              step="any"
              min="0.01"
              value={formData.amount || ''}
              onChange={(e) => handleAmountChange(e.target.value)}
              className="w-full bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/80 dark:border-white/[0.08] focus:border-neutral-400 dark:focus:border-white/25 text-neutral-950 dark:text-white rounded-xl px-4 py-3 font-mono text-lg outline-none transition-colors"
            />
            {formData.id && formData.originalCurrency === 'VES' && formData.originalAmount != null && (
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1 tabular-nums">
                Equivalente guardado: {formData.originalAmount.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs
              </p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5 uppercase tracking-wider">Tipo</label>
            <div className="flex bg-neutral-100 dark:bg-[#222226] p-1 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => setFormData({ ...formData, type: 'expense' })}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${formData.type === 'expense' ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-sm' : 'text-neutral-500 dark:text-neutral-400'}`}
              >
                Gasto
              </button>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, type: 'income' })}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${formData.type === 'income' ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-sm' : 'text-neutral-500 dark:text-neutral-400'}`}
              >
                Ingreso
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5 uppercase tracking-wider">Descripción</label>
            <input
              type="text"
              maxLength={100}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/80 dark:border-white/[0.08] focus:border-neutral-400 dark:focus:border-white/25 text-neutral-950 dark:text-white rounded-xl px-4 py-3 text-sm outline-none transition-colors"
            />
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <label className="block text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5 uppercase tracking-wider">Categoría</label>
              <input
                type="text"
                maxLength={50}
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="w-full bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/80 dark:border-white/[0.08] focus:border-neutral-400 dark:focus:border-white/25 text-neutral-950 dark:text-white rounded-xl px-3.5 py-2.5 text-sm outline-none transition-colors"
              />
            </div>
            <div className="flex-1">
              <label className="block text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5 uppercase tracking-wider">Fecha</label>
              <input
                type="date"
                value={formData.date ? formData.date.split('T')[0] : ''}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                className="w-full bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/80 dark:border-white/[0.08] focus:border-neutral-400 dark:focus:border-white/25 text-neutral-950 dark:text-white rounded-xl px-3.5 py-2.5 text-sm outline-none transition-colors"
              />
            </div>
          </div>

          {wallets.length > 0 && (
            <div>
              <label className="block text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5 uppercase tracking-wider flex items-center gap-1.5">
                <WalletIcon size={13} /> Cuenta
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, walletId: null })}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                    !formData.walletId
                      ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-transparent shadow-sm'
                      : 'bg-neutral-50 dark:bg-[#1E1E22] text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-white/10'
                  }`}
                >
                  Sin cuenta
                </button>
                {wallets.map((w) => {
                  const active = formData.walletId === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setFormData({ ...formData, walletId: w.id })}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                        active
                          ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-transparent shadow-sm'
                          : 'bg-neutral-50 dark:bg-[#1E1E22] text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-white/10'
                      }`}
                    >
                      <InstitutionLogo
                        institutionCode={w.institutionCode}
                        name={w.name}
                        type={w.type}
                        size="xs"
                      />
                      <span>{w.name}</span>
                      <span className="text-[10px] opacity-60">({w.type === 'crypto' ? 'USDT' : w.currency})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 mt-6">
          {formData.id && (
            <button
              type="button"
              onClick={() => onDelete(formData.id)}
              aria-label="Eliminar transacción"
              className="p-3.5 bg-neutral-100 dark:bg-[#1E1E22] border border-neutral-200/80 dark:border-white/[0.08] text-rose-500 rounded-2xl hover:bg-rose-500/10 hover:border-rose-500/30 transition-colors"
            >
              <Trash2 size={18} />
            </button>
          )}
          <button
            type="button"
            disabled={!canSave}
            onClick={() => canSave && onSave(formData)}
            className="flex-1 flex items-center justify-center gap-2 bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 py-3.5 rounded-2xl text-sm font-semibold transition-colors disabled:opacity-40"
          >
            <Save size={16} />
            {formData.id ? 'Guardar cambios' : 'Guardar movimiento'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default EditModal;
