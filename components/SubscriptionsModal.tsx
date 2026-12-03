import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    X,
    Plus,
    Trash2,
    Calendar,
    Check,
    Edit2,
    ArrowUpRight,
    ArrowDownRight,
} from 'lucide-react';
import { RecurringTransaction, TransactionType } from '../types';

const PREDEFINED_EXPENSES = [
    { name: 'Internet', defaultAmount: 30 },
    { name: 'Alquiler', defaultAmount: 250 },
    { name: 'Netflix', defaultAmount: 10 },
    { name: 'Spotify', defaultAmount: 6 },
    { name: 'Teléfono', defaultAmount: 12 },
    { name: 'Gimnasio', defaultAmount: 35 },
];

const PREDEFINED_INCOMES = [
    { name: 'Salario', defaultAmount: 500 },
    { name: 'Quincena', defaultAmount: 250 },
    { name: 'Freelance', defaultAmount: 200 },
    { name: 'Alquiler', defaultAmount: 300 },
    { name: 'Intereses', defaultAmount: 50 },
];

export interface RecurringPanelProps {
    type: TransactionType;
    recurringItems: RecurringTransaction[];
    onUpdate: (items: RecurringTransaction[]) => void;
}

export const RecurringPanel: React.FC<RecurringPanelProps> = ({
    type,
    recurringItems = [],
    onUpdate,
}) => {
    const [isAdding, setIsAdding] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [newName, setNewName] = useState('');
    const [newAmount, setNewAmount] = useState('');
    const [newDay, setNewDay] = useState<string>('1');

    useEffect(() => {
        setIsAdding(false);
        setEditingId(null);
        setNewName('');
        setNewAmount('');
        setNewDay('1');
    }, [type]);

    const presets = type === 'expense' ? PREDEFINED_EXPENSES : PREDEFINED_INCOMES;

    const handlePredefinedClick = (preset: { name: string; defaultAmount: number }) => {
        setNewName(preset.name);
        setNewAmount(String(preset.defaultAmount));
        setNewDay('1');
        setEditingId(null);
        setIsAdding(true);
    };

    const handleEditClick = (item: RecurringTransaction) => {
        setNewName(item.name);
        setNewAmount(String(item.amount));
        setNewDay(String(item.day));
        setEditingId(item.id);
        setIsAdding(true);
    };

    const resetForm = () => {
        setNewName('');
        setNewAmount('');
        setNewDay('1');
        setEditingId(null);
        setIsAdding(false);
    };

    const handleSave = (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        const trimmedName = newName.trim();
        if (!trimmedName || !newAmount || !newDay) return;

        const cleanAmount = newAmount.replace(',', '.').replace(/\.{2,}/g, '.');
        const amount = parseFloat(cleanAmount);
        const day = parseInt(newDay, 10);

        if (Number.isNaN(amount) || amount <= 0) return;
        if (Number.isNaN(day) || day < 1 || day > 31) return;

        if (editingId) {
            onUpdate(
                recurringItems.map((item) =>
                    item.id === editingId
                        ? { ...item, name: trimmedName, amount, day, type }
                        : item
                )
            );
        } else {
            const newItem: RecurringTransaction = {
                id: Date.now().toString(),
                name: trimmedName,
                amount,
                day,
                type,
                category: type === 'income' ? 'Ingreso Fijo' : 'Gasto Fijo',
            };
            onUpdate([...recurringItems, newItem]);
        }

        resetForm();
    };

    const handleDelete = (id: string) => {
        onUpdate(recurringItems.filter((item) => item.id !== id));
    };

    // Deduplicate items by type + name for clean global display
    const filteredItems = recurringItems
        .filter((item) => item.type === type && item.category !== 'Ahorro')
        .reduce((acc, curr) => {
            const key = `${curr.type}-${curr.name.toLowerCase()}`;
            if (!acc.some((i) => `${i.type}-${i.name.toLowerCase()}` === key)) {
                acc.push(curr);
            }
            return acc;
        }, [] as RecurringTransaction[]);

    const totalAmount = filteredItems.reduce((acc, curr) => acc + curr.amount, 0);

    return (
        <div className="flex-1 flex flex-col gap-4">
            {/* Summary Banner */}
            <div className="flex items-center justify-between px-4 py-3.5 rounded-2xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/70 dark:border-white/[0.06] tabular-nums">
                <div>
                    <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                        Total mensual ({type === 'expense' ? 'Gastos fijos' : 'Ingresos fijos'})
                    </p>
                    <p className="text-xs text-neutral-400 dark:text-neutral-500 mt-0.5">
                        {filteredItems.length} {filteredItems.length === 1 ? 'programado' : 'programados'}
                    </p>
                </div>
                <span className={`text-xl font-bold tracking-tight ${type === 'income' ? 'text-emerald-500' : 'text-neutral-950 dark:text-white'}`}>
                    {type === 'income' ? '+' : '-'}${totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
            </div>

            {/* Quick Presets */}
            {!isAdding && (
                <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2 px-0.5">
                        {type === 'expense' ? 'Fijos frecuentes' : 'Ingresos frecuentes'}
                    </p>
                    <div className="flex flex-wrap gap-2">
                        {presets.map((preset) => (
                            <button
                                key={preset.name}
                                type="button"
                                onClick={() => handlePredefinedClick(preset)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/70 dark:border-white/[0.07] hover:border-neutral-400 dark:hover:border-white/25 text-xs font-semibold text-neutral-800 dark:text-neutral-200 transition-colors"
                            >
                                <Plus size={13} className="text-neutral-500" />
                                <span>{preset.name}</span>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Inline Form */}
            <AnimatePresence>
                {isAdding && (
                    <motion.form
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        onSubmit={handleSave}
                        className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/80 dark:border-white/10 space-y-3"
                    >
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-neutral-950 dark:text-white">
                                {editingId
                                    ? `Editar ${type === 'expense' ? 'gasto fijo' : 'ingreso fijo'}`
                                    : `Nuevo ${type === 'expense' ? 'gasto fijo' : 'ingreso fijo'}`}
                            </span>
                            <button
                                type="button"
                                onClick={resetForm}
                                className="p-1 text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                            >
                                <X size={15} />
                            </button>
                        </div>

                        <input
                            autoFocus
                            type="text"
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            placeholder={type === 'expense' ? 'Ej: Internet, Alquiler, Netflix' : 'Ej: Salario, Quincena'}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#161619] border border-neutral-200/80 dark:border-white/[0.08] focus:border-neutral-400 dark:focus:border-white/25 text-sm font-semibold text-neutral-950 dark:text-white outline-none transition-colors"
                        />

                        <div className="grid grid-cols-2 gap-2.5">
                            <div>
                                <label className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">
                                    Monto (USD)
                                </label>
                                <input
                                    type="number"
                                    step="any"
                                    inputMode="decimal"
                                    value={newAmount}
                                    onChange={(e) => setNewAmount(e.target.value)}
                                    placeholder="0.00"
                                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#161619] border border-neutral-200/80 dark:border-white/[0.08] focus:border-neutral-400 dark:focus:border-white/25 text-sm font-bold text-neutral-950 dark:text-white tabular-nums outline-none"
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">
                                    Día del mes (1-31)
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    max="31"
                                    inputMode="numeric"
                                    value={newDay}
                                    onChange={(e) => setNewDay(e.target.value)}
                                    placeholder="15"
                                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#161619] border border-neutral-200/80 dark:border-white/[0.08] focus:border-neutral-400 dark:focus:border-white/25 text-sm font-bold text-neutral-950 dark:text-white tabular-nums outline-none"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                                type="button"
                                onClick={resetForm}
                                className="py-2.5 rounded-xl bg-white dark:bg-[#161619] border border-neutral-200/80 dark:border-white/[0.08] text-neutral-700 dark:text-neutral-300 text-xs font-semibold hover:bg-neutral-100 dark:hover:bg-white/[0.06] transition-colors"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={!newName.trim() || !newAmount}
                                className="py-2.5 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity disabled:opacity-40"
                            >
                                <Check size={14} strokeWidth={2.5} />
                                <span>Guardar</span>
                            </button>
                        </div>
                    </motion.form>
                )}
            </AnimatePresence>

            {/* Scheduled Items List */}
            <div className="flex-1 flex flex-col gap-2">
                {filteredItems.map((item) => (
                    <div
                        key={item.id}
                        className="flex items-center justify-between p-3.5 rounded-2xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/60 dark:border-white/[0.06]"
                    >
                        <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-7 h-7 flex items-center justify-center shrink-0 ${item.type === 'income' ? 'text-emerald-500' : 'text-rose-500'}`}>
                                {item.type === 'income' ? (
                                    <ArrowUpRight size={22} strokeWidth={2.2} />
                                ) : (
                                    <ArrowDownRight size={22} strokeWidth={2.2} />
                                )}
                            </div>
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-neutral-950 dark:text-white truncate">
                                    {item.name}
                                </p>
                                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1 mt-0.5">
                                    <Calendar size={11} />
                                    <span>Día {item.day} de cada mes</span>
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 ml-2">
                            <span className={`text-sm font-bold tabular-nums mr-1.5 ${item.type === 'income' ? 'text-emerald-500' : 'text-neutral-950 dark:text-white'}`}>
                                {item.type === 'income' ? '+' : '-'}${item.amount.toFixed(2)}
                            </span>
                            <button
                                type="button"
                                onClick={() => handleEditClick(item)}
                                aria-label={`Editar ${item.name}`}
                                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-200/70 dark:hover:bg-white/10 transition-colors"
                            >
                                <Edit2 size={14} />
                            </button>
                            <button
                                type="button"
                                onClick={() => handleDelete(item.id)}
                                aria-label={`Eliminar ${item.name}`}
                                className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            >
                                <Trash2 size={14} />
                            </button>
                        </div>
                    </div>
                ))}

                {filteredItems.length === 0 && !isAdding && (
                    <div className="flex-1 flex items-center justify-center text-center py-8 text-xs text-neutral-500 dark:text-neutral-400">
                        No tienes {type === 'expense' ? 'gastos fijos' : 'ingresos fijos'} programados.
                    </div>
                )}
            </div>

            {/* Add Custom Button */}
            {!isAdding && (
                <button
                    type="button"
                    onClick={() => {
                        setEditingId(null);
                        setNewName('');
                        setNewAmount('');
                        setNewDay('1');
                        setIsAdding(true);
                    }}
                    className="mt-auto w-full py-3.5 rounded-2xl border border-dashed border-neutral-300 dark:border-white/15 text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white hover:border-neutral-500 dark:hover:border-white/30 flex items-center justify-center gap-1.5 transition-colors"
                >
                    <Plus size={15} />
                    <span>Agregar {type === 'expense' ? 'gasto fijo' : 'ingreso fijo'}</span>
                </button>
            )}
        </div>
    );
};

interface SubscriptionsModalProps {
    isOpen: boolean;
    onClose: () => void;
    recurringItems: RecurringTransaction[];
    onUpdate: (items: RecurringTransaction[]) => void;
    initialTab?: TransactionType;
}

const SubscriptionsModal: React.FC<SubscriptionsModalProps> = ({
    isOpen,
    onClose,
    recurringItems = [],
    onUpdate,
    initialTab = 'expense',
}) => {
    const [activeTab, setActiveTab] = useState<TransactionType>(initialTab);

    useEffect(() => {
        if (isOpen) setActiveTab(initialTab);
    }, [isOpen, initialTab]);

    if (typeof document === 'undefined') return null;

    return createPortal(
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={onClose}
                    className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-md"
                >
                    <motion.div
                        initial={{ y: 28, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: 28, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full sm:max-w-lg h-[84vh] sm:h-[680px] max-h-[88vh] bg-white dark:bg-[#161619] rounded-t-[32px] sm:rounded-[32px] border border-neutral-200/80 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden"
                    >
                        <div className="px-6 pt-6 pb-4 shrink-0">
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <h2 className="text-lg font-bold text-neutral-950 dark:text-white tracking-tight">
                                        {activeTab === 'expense' ? 'Gastos fijos' : 'Ingresos fijos'}
                                    </h2>
                                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                                        {activeTab === 'expense'
                                            ? 'Suscripciones y pagos mensuales automáticos'
                                            : 'Salarios y entradas fijas de cada mes'}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    aria-label="Cerrar"
                                    className="p-2 rounded-full bg-neutral-100 dark:bg-white/[0.07] text-neutral-500 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-white/[0.14] transition-colors"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <div className="bg-neutral-100 dark:bg-[#222226] p-1 rounded-2xl grid grid-cols-2 gap-1">
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('expense')}
                                    className={`py-2 text-xs font-bold rounded-xl transition-all ${
                                        activeTab === 'expense'
                                            ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-sm'
                                            : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                                    }`}
                                >
                                    Gastos fijos
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('income')}
                                    className={`py-2 text-xs font-bold rounded-xl transition-all ${
                                        activeTab === 'income'
                                            ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-sm'
                                            : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                                    }`}
                                >
                                    Ingresos fijos
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-6 scrollable-list">
                            <div className="min-h-full flex flex-col">
                                <RecurringPanel
                                    type={activeTab}
                                    recurringItems={recurringItems}
                                    onUpdate={onUpdate}
                                />
                            </div>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
};

export default SubscriptionsModal;
