import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowUp,
  ArrowUpRight,
  ArrowDownRight,
  ArrowLeftRight,
  Mic,
  MicOff,
  RotateCcw,
  Undo2,
  Check,
  X,
  Wallet as WalletIcon,
  Target,
  Repeat,
  PieChart,
  Loader2,
} from 'lucide-react';
import {
  Transaction,
  Wallet,
  RateData,
  DinoMessage,
  DinoCard,
  DinoExecutedAction,
  DinoPendingAction,
} from '../types';
import { dinoService } from '../services/dinoService';
import DinoIcon from './DinoIcon';
import { AiAdvisorModal } from './AiAdvisorModal';

export interface DinoWorkspaceProps {
  transactions: Transaction[];
  wallets: Wallet[];
  rates: RateData;
  userId?: string;
  userName?: string;
  onDataMutated?: () => Promise<void> | void;
}

const DINO_ROTATING_PROMPTS = [
  '¿Cómo voy este mes?',
  '¿En qué he gastado más?',
  '¿Cuánto tengo en cada cuenta?',
  '¿Me alcanza para gastar $50 hoy?',
  'Anota un gasto de $12 en comida',
  '¿Cuáles fueron mis últimos movimientos?',
  '¿Cómo puedo reducir mis gastos este mes?',
  '¿Cuánto ingresé este mes?',
  'Simula comprar algo de $80 esta semana',
];

const DINO_PROMPT_IDX_KEY = 'cuentalo_dino_prompt_idx';
const DINO_MESSAGES_CACHE_PREFIX = 'cuentalo_dino_messages_cache_';
const MAX_MEMORY_MESSAGES = 40;

function readPromptOffset(poolLength: number): number {
  if (poolLength <= 1) return 0;
  try {
    const raw = localStorage.getItem(DINO_PROMPT_IDX_KEY);
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isNaN(parsed) ? 0 : ((parsed % poolLength) + poolLength) % poolLength;
  } catch {
    return 0;
  }
}

function advancePromptOffset(poolLength: number, step = 1): number {
  if (poolLength <= 1) return 0;
  try {
    const cur = readPromptOffset(poolLength);
    const next = (cur + step) % poolLength;
    localStorage.setItem(DINO_PROMPT_IDX_KEY, String(next));
    return next;
  } catch {
    return 0;
  }
}

function loadCachedMessages(userId?: string | null): DinoMessage[] {
  if (!userId) return [];
  try {
    const raw = sessionStorage.getItem(`${DINO_MESSAGES_CACHE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCachedMessages(userId: string | null | undefined, msgs: DinoMessage[]) {
  if (!userId) return;
  try {
    sessionStorage.setItem(`${DINO_MESSAGES_CACHE_PREFIX}${userId}`, JSON.stringify(msgs.slice(-30)));
  } catch {}
}

function filterAllowedPrompts(list?: string[]): string[] {
  const blocked = /(bcv|usdt|tasa|brecha|cambiari|presupuesto|ahorro)/i;
  const cleaned = (list || []).filter((p) => p && !blocked.test(p));
  const merged = [...DINO_ROTATING_PROMPTS];
  for (const item of cleaned) {
    if (!merged.includes(item)) merged.push(item);
  }
  return merged;
}

// Persistent module-level session store so Dino keeps active chats & in-flight "thinking" state across tab switches
interface DinoSessionState {
  userId: string | null;
  activeTab: 'chat' | 'summary';
  messages: DinoMessage[];
  promptPool: string[];
  promptOffset: number;
  input: string;
  sending: boolean;
  busyActionId: string | null;
  errorBanner: string | null;
  hydrated: boolean;
}

let dinoStore: DinoSessionState = {
  userId: null,
  activeTab: 'chat',
  messages: [],
  promptPool: DINO_ROTATING_PROMPTS,
  promptOffset: readPromptOffset(DINO_ROTATING_PROMPTS.length),
  input: '',
  sending: false,
  busyActionId: null,
  errorBanner: null,
  hydrated: false,
};

const dinoListeners = new Set<() => void>();
let latestOnDataMutated: (() => Promise<void> | void) | undefined;

function emitDinoStore() {
  dinoListeners.forEach((fn) => fn());
}

function resetDinoStoreOnLogout() {
  dinoStore = {
    userId: null,
    activeTab: 'chat',
    messages: [],
    promptPool: DINO_ROTATING_PROMPTS,
    promptOffset: readPromptOffset(DINO_ROTATING_PROMPTS.length),
    input: '',
    sending: false,
    busyActionId: null,
    errorBanner: null,
    hydrated: false,
  };
  latestOnDataMutated = undefined;
  emitDinoStore();
}

if (typeof window !== 'undefined') {
  window.addEventListener('cuentalo:logout', resetDinoStoreOnLogout);
}

function updateDinoStore(updater: Partial<DinoSessionState> | ((prev: DinoSessionState) => DinoSessionState)) {
  const next = typeof updater === 'function' ? updater(dinoStore) : { ...dinoStore, ...updater };
  dinoStore = next.messages.length > MAX_MEMORY_MESSAGES
    ? { ...next, messages: next.messages.slice(-MAX_MEMORY_MESSAGES) }
    : next;
  emitDinoStore();
}

function ensureDinoUser(userId?: string) {
  const normalized = userId || null;
  if (!normalized || dinoStore.userId === normalized) return;

  // First userId hydration during same session: preserve any in-progress messages/sending
  if (dinoStore.userId === null && (dinoStore.messages.length > 0 || dinoStore.sending)) {
    dinoStore = { ...dinoStore, userId: normalized };
    saveCachedMessages(normalized, dinoStore.messages);
    emitDinoStore();
    return;
  }

  const cached = loadCachedMessages(normalized);
  dinoStore = {
    userId: normalized,
    activeTab: 'chat',
    messages: cached,
    promptPool: DINO_ROTATING_PROMPTS,
    promptOffset: readPromptOffset(DINO_ROTATING_PROMPTS.length),
    input: '',
    sending: false,
    busyActionId: null,
    errorBanner: null,
    hydrated: false,
  };
  emitDinoStore();
}

function hydrateDinoHistoryIfNeeded() {
  if (dinoStore.hydrated || dinoStore.sending) return;
  const targetUserId = dinoStore.userId;
  dinoStore = { ...dinoStore, hydrated: true };

  dinoService
    .getHistory()
    .then((res) => {
      // Never overwrite if user changed or started chatting/sending while history was loading
      if (dinoStore.userId !== targetUserId) return;
      const nextPool =
        Array.isArray(res.suggestions) && res.suggestions.length > 0
          ? filterAllowedPrompts(res.suggestions)
          : dinoStore.promptPool;

      if (dinoStore.sending || dinoStore.messages.length > 0) {
        updateDinoStore({ promptPool: nextPool });
        return;
      }

      const remoteMsgs = res.messages || [];
      saveCachedMessages(targetUserId, remoteMsgs);
      updateDinoStore({
        messages: remoteMsgs,
        promptPool: nextPool,
      });
    })
    .catch(() => {
      // Keep local/default view silently
    });
}

async function sendDinoMessagePersistent(rawText: string) {
  const text = rawText.trim();
  if (!text || dinoStore.sending) return;

  const targetUserId = dinoStore.userId;
  const nextOffset = advancePromptOffset(dinoStore.promptPool.length, 1);
  const optimisticUserMsg: DinoMessage = {
    id: `temp_${Date.now()}`,
    role: 'user',
    content: text,
    actions: [],
    pendingActions: [],
    cards: [],
    createdAt: new Date().toISOString(),
  };

  updateDinoStore((prev) => {
    const nextMsgs = [...prev.messages, optimisticUserMsg];
    saveCachedMessages(targetUserId, nextMsgs);
    return {
      ...prev,
      errorBanner: null,
      input: '',
      sending: true,
      hydrated: true,
      promptOffset: nextOffset,
      messages: nextMsgs,
    };
  });

  try {
    const res = await dinoService.sendMessage(text);
    if (dinoStore.userId !== targetUserId) return;
    updateDinoStore((prev) => {
      const nextMsgs = [
        ...prev.messages.filter((m) => m.id !== optimisticUserMsg.id),
        res.userMessage,
        res.assistantMessage,
      ];
      saveCachedMessages(targetUserId, nextMsgs);
      return {
        ...prev,
        messages: nextMsgs,
        sending: false,
      };
    });
    if (res.didMutateData && latestOnDataMutated) {
      await latestOnDataMutated();
    }
  } catch (err: any) {
    if (dinoStore.userId !== targetUserId) return;
    updateDinoStore((prev) => {
      const nextMsgs = prev.messages.filter((m) => m.id !== optimisticUserMsg.id);
      saveCachedMessages(targetUserId, nextMsgs);
      return {
        ...prev,
        errorBanner: err?.message || 'No se pudo conectar con Dino.',
        messages: nextMsgs,
        input: prev.input || text,
        sending: false,
      };
    });
  }
}

// Safe inline markdown renderer (**bold** and line breaks, zero dangerouslySetInnerHTML)
function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-neutral-950 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedDinoText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-[14px] leading-relaxed text-neutral-800 dark:text-neutral-200">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        const bulletMatch = trimmed.match(/^(?:•|-|\*)\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={i} className="flex items-start gap-2 pl-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-neutral-900 dark:bg-white shrink-0 mt-2" />
              <p className="flex-1">{renderInlineBold(bulletMatch[1])}</p>
            </div>
          );
        }
        return <p key={i}>{renderInlineBold(trimmed)}</p>;
      })}
    </div>
  );
}

// ─── Rich Data Cards inside Chat ─────────────────────────────────────────────

const DinoDataCard: React.FC<{ card: DinoCard }> = ({ card }) => {
  if (card.type === 'metrics' && card.data) {
    const d = card.data;
    return (
      <div className="rounded-2xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/70 dark:border-white/[0.06] p-3.5 space-y-3 tabular-nums">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">{card.title}</p>
            <p className="text-xl font-bold text-neutral-950 dark:text-white tracking-tight mt-0.5">
              ${Number(d.balanceUsd || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
            ≈ {Number(d.balanceBs || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-white dark:bg-[#161619] border border-neutral-200/60 dark:border-white/[0.05] p-2.5">
            <span className="block text-[10px] text-neutral-500 dark:text-neutral-400">Ingresos</span>
            <span className="text-sm font-bold text-emerald-500">
              +${Number(d.incomeUsd || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}
            </span>
          </div>
          <div className="rounded-xl bg-white dark:bg-[#161619] border border-neutral-200/60 dark:border-white/[0.05] p-2.5">
            <span className="block text-[10px] text-neutral-500 dark:text-neutral-400">Gastos</span>
            <span className="text-sm font-bold text-rose-500">
              -${Number(d.expenseUsd || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}
            </span>
          </div>
          <div className="rounded-xl bg-white dark:bg-[#161619] border border-neutral-200/60 dark:border-white/[0.05] p-2.5">
            <span className="block text-[10px] text-neutral-500 dark:text-neutral-400">Margen</span>
            <span className="text-sm font-bold text-neutral-950 dark:text-white">
              {Number(d.savingsRate || 0).toFixed(1)}%
            </span>
          </div>
        </div>

        {Array.isArray(d.topCategories) && d.topCategories.length > 0 && (
          <div className="space-y-1.5 pt-1 border-t border-neutral-200/60 dark:border-white/[0.06]">
            {d.topCategories.map((c: any) => (
              <div key={c.category} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-neutral-700 dark:text-neutral-300 font-medium">{c.category}</span>
                  <span className="text-neutral-500 dark:text-neutral-400">
                    ${Number(c.amount).toFixed(2)} · {c.percentage}%
                  </span>
                </div>
                <div className="w-full h-1 rounded-full bg-neutral-200 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-neutral-900 dark:bg-white"
                    style={{ width: `${Math.min(100, Math.max(4, Number(c.percentage) || 0))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (card.type === 'wallets' && Array.isArray(card.data?.wallets)) {
    return (
      <div className="rounded-2xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/70 dark:border-white/[0.06] p-3.5 space-y-2 tabular-nums">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-neutral-900 dark:text-white">{card.title}</span>
          {card.subtitle && <span className="text-[11px] text-neutral-500 dark:text-neutral-400">{card.subtitle}</span>}
        </div>
        <div className="space-y-1.5">
          {card.data.wallets.map((w: any) => (
            <div
              key={w.id || w.name}
              className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-[#161619] border border-neutral-200/60 dark:border-white/[0.05]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: w.color || '#10B981' }} />
                <span className="text-xs font-semibold text-neutral-900 dark:text-white truncate">{w.name}</span>
              </div>
              <span className="text-xs font-bold text-neutral-900 dark:text-white shrink-0 ml-2">
                {w.currency === 'VES'
                  ? `${Number(w.currentBalance).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs`
                  : `$${Number(w.currentBalance).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (card.type === 'simulation' && Array.isArray(card.data?.rows)) {
    return (
      <div className="rounded-2xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/70 dark:border-white/[0.06] p-3.5 space-y-2 tabular-nums">
        <div>
          <p className="text-xs font-semibold text-neutral-900 dark:text-white">{card.title}</p>
          {card.subtitle && <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">{card.subtitle}</p>}
        </div>
        <div className="divide-y divide-neutral-200/60 dark:divide-white/[0.06]">
          {card.data.rows.map((row: any, idx: number) => (
            <div key={idx} className="flex items-center justify-between py-1.5 text-xs">
              <span className="text-neutral-600 dark:text-neutral-400">{row.label}</span>
              <span className="font-semibold text-neutral-950 dark:text-white">{row.value}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (card.type === 'transactions' && Array.isArray(card.data?.items)) {
    return (
      <div className="rounded-2xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/70 dark:border-white/[0.06] p-3.5 space-y-2 tabular-nums">
        <div>
          <p className="text-xs font-semibold text-neutral-900 dark:text-white">{card.title}</p>
          {card.subtitle && <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">{card.subtitle}</p>}
        </div>
        <div className="space-y-1.5">
          {card.data.items.map((item: any) => (
            <div
              key={item.id}
              className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-[#161619] border border-neutral-200/60 dark:border-white/[0.05]"
            >
              <div className="flex items-center gap-2 min-w-0">
                {item.type === 'income' ? (
                  <ArrowUpRight size={15} className="text-emerald-500 shrink-0" />
                ) : (
                  <ArrowDownRight size={15} className="text-rose-500 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-neutral-900 dark:text-white truncate">{item.description}</p>
                  <p className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                    {[item.date, item.walletName].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </div>
              <span className={`text-xs font-bold shrink-0 ml-2 ${item.type === 'income' ? 'text-emerald-500' : 'text-neutral-900 dark:text-white'}`}>
                {item.type === 'income' ? '+' : '-'}${Number(item.amountUsd).toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (card.type === 'budget' && card.data) {
    const cats = Array.isArray(card.data.categories) ? card.data.categories : [];
    const recs = Array.isArray(card.data.recurring) ? card.data.recurring : [];
    return (
      <div className="rounded-2xl bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-200/70 dark:border-white/[0.06] p-3.5 space-y-2.5 tabular-nums">
        <div>
          <p className="text-xs font-semibold text-neutral-900 dark:text-white">{card.title}</p>
          {card.subtitle && <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">{card.subtitle}</p>}
        </div>
        {cats.length > 0 && (
          <div className="space-y-2">
            {cats.map((c: any) => (
              <div key={c.name} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-neutral-800 dark:text-neutral-200">{c.name}</span>
                  <span className={c.remaining < 0 ? 'text-rose-500 font-semibold' : 'text-neutral-500 dark:text-neutral-400'}>
                    ${Number(c.spent).toFixed(0)} / ${Number(c.assignedAmount).toFixed(0)}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-neutral-200 dark:bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${c.remaining < 0 ? 'bg-rose-500' : 'bg-neutral-900 dark:bg-white'}`}
                    style={{ width: `${Math.min(100, Math.max(4, Number(c.pct) || 0))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
        {recs.length > 0 && (
          <div className="pt-2 border-t border-neutral-200/60 dark:border-white/[0.06] space-y-1">
            {recs.map((r: any) => (
              <div key={r.id} className="flex justify-between text-[11px]">
                <span className="text-neutral-600 dark:text-neutral-400">
                  {r.name} · Día {r.day}
                </span>
                <span className={`font-semibold ${r.type === 'income' ? 'text-emerald-500' : 'text-neutral-900 dark:text-white'}`}>
                  {r.type === 'income' ? '+' : '-'}${Number(r.amount).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return null;
};

// ─── Executed Action Receipt Card (with 1-tap Undo) ──────────────────────────

const ExecutedActionCard: React.FC<{
  action: DinoExecutedAction;
  busy: boolean;
  onUndo: (actionId: string) => void;
}> = ({ action, busy, onUndo }) => {
  const isUndone = action.status === 'undone';

  const renderIcon = () => {
    if (action.kind === 'transaction') {
      return action.direction === 'income'
        ? <ArrowUpRight size={18} className="text-emerald-500" strokeWidth={2.2} />
        : <ArrowDownRight size={18} className="text-rose-500" strokeWidth={2.2} />;
    }
    if (action.kind === 'transfer') return <ArrowLeftRight size={16} className="text-neutral-700 dark:text-neutral-200" />;
    if (action.kind === 'wallet') return <WalletIcon size={16} className="text-neutral-700 dark:text-neutral-200" />;
    if (action.kind === 'budget') return <PieChart size={16} className="text-neutral-700 dark:text-neutral-200" />;
    if (action.kind === 'recurring') return <Repeat size={16} className="text-neutral-700 dark:text-neutral-200" />;
    if (action.kind === 'goal') return <Target size={16} className="text-neutral-700 dark:text-neutral-200" />;
    return <Check size={16} className="text-neutral-700 dark:text-neutral-200" />;
  };

  return (
    <div className={`rounded-2xl p-3 border transition-opacity ${
      isUndone
        ? 'bg-neutral-100/60 dark:bg-white/[0.03] border-neutral-200/50 dark:border-white/[0.05] opacity-60'
        : 'bg-neutral-50 dark:bg-[#1E1E22] border-neutral-200/70 dark:border-white/[0.08]'
    }`}>
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-white dark:bg-[#161619] border border-neutral-200/60 dark:border-white/[0.06] flex items-center justify-center shrink-0">
            {renderIcon()}
          </div>
          <div className="min-w-0">
            <p className={`text-xs font-semibold text-neutral-950 dark:text-white truncate ${isUndone ? 'line-through' : ''}`}>
              {action.title}
            </p>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
              {action.subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-col items-end shrink-0 gap-1">
          {action.amountLabel && (
            <span className={`text-xs font-bold tabular-nums ${
              isUndone
                ? 'line-through text-neutral-400'
                : action.direction === 'income'
                  ? 'text-emerald-500'
                  : 'text-neutral-950 dark:text-white'
            }`}>
              {action.amountLabel}
            </span>
          )}
          {isUndone ? (
            <span className="text-[10px] font-medium text-neutral-500">Deshecho</span>
          ) : action.canUndo ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onUndo(action.actionId)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white transition-colors disabled:opacity-40"
            >
              {busy ? <Loader2 size={11} className="animate-spin" /> : <Undo2 size={11} />}
              <span>Deshacer</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};

// ─── Pending Confirmation Card (Mixed Mode: Edit / Delete) ───────────────────

const PendingActionCard: React.FC<{
  pending: DinoPendingAction;
  busy: boolean;
  onDecision: (actionId: string, decision: 'confirm' | 'cancel') => void;
}> = ({ pending, busy, onDecision }) => {
  const isPending = pending.status === 'pending';

  return (
    <div className="rounded-2xl p-3.5 bg-neutral-50 dark:bg-[#1E1E22] border border-neutral-300/80 dark:border-white/15 space-y-2.5">
      <div>
        <p className="text-xs font-bold text-neutral-950 dark:text-white">{pending.title}</p>
        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">{pending.description}</p>
      </div>

      {pending.details?.length > 0 && (
        <div className="rounded-xl bg-white dark:bg-[#161619] border border-neutral-200/60 dark:border-white/[0.06] px-3 py-2 space-y-1">
          {pending.details.map((d, i) => (
            <div key={i} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-neutral-500 dark:text-neutral-400">{d.label}</span>
              <span className="font-semibold text-neutral-900 dark:text-white text-right">{d.value}</span>
            </div>
          ))}
        </div>
      )}

      {isPending ? (
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => onDecision(pending.actionId, 'cancel')}
            className="py-2 rounded-xl bg-white dark:bg-[#161619] border border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-300 text-xs font-semibold hover:bg-neutral-100 dark:hover:bg-white/[0.08] transition-colors disabled:opacity-40"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onDecision(pending.actionId, 'confirm')}
            className="py-2 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold hover:opacity-90 flex items-center justify-center gap-1.5 transition-opacity disabled:opacity-40"
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} strokeWidth={2.5} />}
            <span>Confirmar</span>
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
          {pending.status === 'confirmed' ? <Check size={13} className="text-emerald-500" /> : <X size={13} />}
          <span>{pending.resolvedText || (pending.status === 'confirmed' ? 'Confirmado' : 'Cancelado')}</span>
        </div>
      )}
    </div>
  );
};

// ─── Memoized Message List (avoids re-rendering bubbles while typing) ─────────

const DinoMessageList = React.memo<{
  messages: DinoMessage[];
  busyActionId: string | null;
  onUndo: (actionId: string) => void;
  onDecision: (actionId: string, decision: 'confirm' | 'cancel') => void;
}>(({ messages, busyActionId, onUndo, onDecision }) => (
  <>
    {messages.map((msg) => {
      const isUser = msg.role === 'user';
      return (
        <motion.div
          key={msg.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className={`flex ${isUser ? 'justify-end' : 'justify-start items-start gap-2.5'}`}
        >
          {!isUser && (
            <div className="w-7 h-7 rounded-xl bg-neutral-200/80 dark:bg-white/[0.08] text-neutral-900 dark:text-white flex items-center justify-center shrink-0 mt-0.5">
              <DinoIcon className="w-4 h-4" />
            </div>
          )}

          <div className={`max-w-[86%] space-y-2 ${isUser ? '' : 'flex-1 min-w-0'}`}>
            <div
              className={
                isUser
                  ? 'px-3.5 py-2.5 rounded-2xl rounded-br-md bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-[14px] leading-relaxed font-medium'
                  : 'px-4 py-3 rounded-2xl rounded-bl-md bg-white dark:bg-[#161619] border border-neutral-200/70 dark:border-white/[0.07]'
              }
            >
              {isUser ? msg.content : <FormattedDinoText text={msg.content} />}
            </div>

            {!isUser && msg.cards?.length > 0 && (
              <div className="space-y-2" onPointerDown={(e) => e.stopPropagation()}>
                {msg.cards.map((card, idx) => (
                  <DinoDataCard key={`${msg.id}_card_${idx}`} card={card} />
                ))}
              </div>
            )}

            {!isUser && msg.actions?.length > 0 && (
              <div className="space-y-2" onPointerDown={(e) => e.stopPropagation()}>
                {msg.actions.map((act) => (
                  <ExecutedActionCard
                    key={act.actionId}
                    action={act}
                    busy={busyActionId === act.actionId}
                    onUndo={onUndo}
                  />
                ))}
              </div>
            )}

            {!isUser && msg.pendingActions?.length > 0 && (
              <div className="space-y-2" onPointerDown={(e) => e.stopPropagation()}>
                {msg.pendingActions.map((pend) => (
                  <PendingActionCard
                    key={pend.actionId}
                    pending={pend}
                    busy={busyActionId === pend.actionId}
                    onDecision={onDecision}
                  />
                ))}
              </div>
            )}
          </div>
        </motion.div>
      );
    })}
  </>
));

// ─── Main Dino Workspace ─────────────────────────────────────────────────────

export const DinoWorkspace: React.FC<DinoWorkspaceProps> = ({
  transactions,
  wallets,
  rates,
  userId,
  userName,
  onDataMutated,
}) => {
  useEffect(() => {
    latestOnDataMutated = onDataMutated;
    return () => {
      if (latestOnDataMutated === onDataMutated) {
        latestOnDataMutated = undefined;
      }
    };
  }, [onDataMutated]);

  const [, forceStoreTick] = useState(0);
  const [localInput, setLocalInput] = useState(() => dinoStore.input);
  const localInputRef = useRef(localInput);
  localInputRef.current = localInput;

  useEffect(() => {
    ensureDinoUser(userId);
    setLocalInput(dinoStore.input);
    const onUpdate = () => forceStoreTick((n) => n + 1);
    dinoListeners.add(onUpdate);
    hydrateDinoHistoryIfNeeded();
    return () => {
      dinoStore = { ...dinoStore, input: localInputRef.current };
      dinoListeners.delete(onUpdate);
    };
  }, [userId]);

  const {
    activeTab,
    messages,
    promptPool,
    promptOffset,
    sending,
    busyActionId,
    errorBanner,
  } = dinoStore;

  const setActiveTab = (tab: 'chat' | 'summary') => updateDinoStore({ activeTab: tab });
  const setErrorBanner = (val: string | null) => updateDinoStore({ errorBanner: val });

  // Voice dictation directly into Dino chat
  const [listeningVoice, setListeningVoice] = useState(false);
  const recognitionRef = useRef<any>(null);

  const listEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const firstName = useMemo(() => {
    const clean = (userName || '').trim();
    return clean ? clean.split(/\s+/)[0] : '';
  }, [userName]);

  // 3 rotating suggested prompts on empty state, plus 1 active follow-up chip during chat
  const suggestedPrompts = useMemo(() => {
    const pool = promptPool.length > 0 ? promptPool : DINO_ROTATING_PROMPTS;
    const count = Math.min(3, pool.length);
    const items: string[] = [];
    for (let i = 0; i < count; i++) {
      items.push(pool[(promptOffset + i) % pool.length]);
    }
    return items;
  }, [promptPool, promptOffset]);

  const currentSuggestion = suggestedPrompts[0] || DINO_ROTATING_PROMPTS[0];

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    });
  }, []);

  useEffect(() => {
    if (activeTab === 'chat' && (messages.length > 0 || sending)) {
      scrollToBottom();
    }
  }, [messages, sending, activeTab, scrollToBottom]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch {}
      }
    };
  }, []);

  const handleSend = useCallback(async (rawText?: string) => {
    const text = (rawText ?? localInputRef.current).trim();
    if (!text || dinoStore.sending) return;
    setLocalInput('');
    await sendDinoMessagePersistent(text);
    if (dinoStore.input && !localInputRef.current) {
      setLocalInput(dinoStore.input);
    }
  }, []);

  const handleConfirmDecision = useCallback(async (actionId: string, decision: 'confirm' | 'cancel') => {
    if (dinoStore.busyActionId) return;
    updateDinoStore({ busyActionId: actionId, errorBanner: null });
    try {
      const res = await dinoService.confirmAction(actionId, decision);
      updateDinoStore((prev) => {
        const nextMsgs = prev.messages.map((m) => ({
          ...m,
          pendingActions: m.pendingActions.map((p) =>
            p.actionId === actionId
              ? { ...p, status: res.status as 'pending' | 'confirmed' | 'cancelled', resolvedText: res.message }
              : p
          ),
        }));
        saveCachedMessages(prev.userId, nextMsgs);
        return { ...prev, messages: nextMsgs, busyActionId: null };
      });
      if (res.didMutateData && latestOnDataMutated) {
        await latestOnDataMutated();
      }
    } catch (err: any) {
      updateDinoStore({
        errorBanner: err?.message || 'No se pudo procesar la confirmación.',
        busyActionId: null,
      });
    }
  }, []);

  const handleUndo = useCallback(async (actionId: string) => {
    if (dinoStore.busyActionId) return;
    updateDinoStore({ busyActionId: actionId, errorBanner: null });
    try {
      const res = await dinoService.undoAction(actionId);
      updateDinoStore((prev) => {
        const nextMsgs: DinoMessage[] = prev.messages.map((m) => ({
          ...m,
          actions: m.actions.map((a) =>
            a.actionId === actionId ? { ...a, status: 'undone' as const, canUndo: false } : a
          ),
        }));
        saveCachedMessages(prev.userId, nextMsgs);
        return { ...prev, messages: nextMsgs, busyActionId: null };
      });
      if (res.didMutateData && latestOnDataMutated) {
        await latestOnDataMutated();
      }
    } catch (err: any) {
      updateDinoStore({
        errorBanner: err?.message || 'No se pudo deshacer esa acción.',
        busyActionId: null,
      });
    }
  }, []);

  const handleClearChat = async () => {
    if (dinoStore.sending) return;
    try {
      const res = await dinoService.clearHistory();
      const nextPool = res.suggestions?.length ? filterAllowedPrompts(res.suggestions) : dinoStore.promptPool;
      const nextOffset = advancePromptOffset(nextPool.length, 3);
      saveCachedMessages(dinoStore.userId, []);
      updateDinoStore({
        messages: [],
        promptPool: nextPool,
        promptOffset: nextOffset,
        errorBanner: null,
      });
    } catch (err: any) {
      updateDinoStore({ errorBanner: err?.message || 'No se pudo reiniciar la conversación.' });
    }
  };

  const toggleVoiceDictation = () => {
    if (listeningVoice) {
      try { recognitionRef.current?.stop(); } catch {}
      setListeningVoice(false);
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setErrorBanner('Tu navegador no soporta dictado por voz. Escribe directamente abajo.');
      return;
    }

    try {
      const rec = new SpeechRecognition();
      rec.lang = 'es-VE';
      rec.continuous = false;
      rec.interimResults = true;
      let latestText = '';

      rec.onstart = () => {
        setErrorBanner(null);
        setListeningVoice(true);
      };
      rec.onresult = (event: any) => {
        let txt = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          txt += event.results[i][0].transcript;
        }
        latestText = txt.trim();
        setLocalInput(latestText);
        if (event.results[event.results.length - 1]?.isFinal && latestText) {
          setListeningVoice(false);
          handleSend(latestText);
        }
      };
      rec.onerror = (event: any) => {
        setListeningVoice(false);
        if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setErrorBanner('No se pudo usar el micrófono en este navegador.');
        }
      };
      rec.onend = () => {
        setListeningVoice(false);
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setListeningVoice(false);
      setErrorBanner('No se pudo iniciar el micrófono.');
    }
  };

  return (
    <div className="h-full flex flex-col w-full text-neutral-900 dark:text-white font-sans">
      {/* Compact Top Bar: Chat | Resumen + New Conversation */}
      <div
        className="flex items-center justify-between gap-2 pb-3 shrink-0"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="bg-neutral-200/80 dark:bg-[#222226] p-1 rounded-xl flex items-center">
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'chat'
                ? 'bg-white dark:bg-[#141417] text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            Chat
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('summary')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'summary'
                ? 'bg-white dark:bg-[#141417] text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            Resumen
          </button>
        </div>

        {activeTab === 'chat' && messages.length > 0 && (
          <button
            type="button"
            onClick={handleClearChat}
            title="Nueva conversación"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-neutral-200/70 dark:bg-[#222226] text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white transition-colors"
          >
            <RotateCcw size={13} />
            <span>Nueva charla</span>
          </button>
        )}
      </div>

      {activeTab === 'summary' ? (
        <div className="flex-1 min-h-0 overflow-y-auto scrollable-list pb-32">
          <AiAdvisorModal
            isOpen={true}
            embedded={true}
            transactions={transactions}
            wallets={wallets}
            rates={rates}
            userId={userId}
          />
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Messages Scroll Area */}
          <div className="flex-1 min-h-0 overflow-y-auto scrollable-list pr-0.5 space-y-3.5 pb-4">
            {messages.length === 0 ? (
              <div className="pt-8 pb-2 flex flex-col items-center text-center">
                <div className="w-14 h-14 rounded-2xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center shadow-sm mb-3.5">
                  <DinoIcon className="w-7 h-7" />
                </div>
                <h2 className="text-lg font-bold tracking-tight text-neutral-950 dark:text-white">
                  {firstName ? `Hola ${firstName}, soy Dino` : 'Hola, soy Dino'}
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 max-w-xs leading-relaxed">
                  Pregúntame sobre tu dinero o pídeme registrar gastos, ingresos, cuentas o simular compras.
                </p>

                {/* 3 Rotating Suggested Questions */}
                <div
                  className="mt-7 w-full space-y-2 text-left"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 px-1">
                    Sugerencias para empezar
                  </span>
                  {suggestedPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleSend(prompt)}
                      className="w-full px-4 py-3 rounded-2xl bg-white dark:bg-[#161619] border border-neutral-200/70 dark:border-white/[0.08] hover:border-neutral-400 dark:hover:border-white/25 text-xs font-semibold text-neutral-900 dark:text-neutral-100 transition-colors flex items-center justify-between gap-2"
                    >
                      <span className="truncate">{prompt}</span>
                      <ArrowUpRight size={15} className="text-neutral-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <DinoMessageList
                  messages={messages}
                  busyActionId={busyActionId}
                  onUndo={handleUndo}
                  onDecision={handleConfirmDecision}
                />

                {sending && (
                  <div className="flex items-start gap-2.5">
                    <div className="w-7 h-7 rounded-xl bg-neutral-200/80 dark:bg-white/[0.08] text-neutral-900 dark:text-white flex items-center justify-center shrink-0 mt-0.5">
                      <DinoIcon className="w-4 h-4" />
                    </div>
                    <div className="px-4 py-3 rounded-2xl rounded-bl-md bg-white dark:bg-[#161619] border border-neutral-200/70 dark:border-white/[0.07] inline-flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                      <Loader2 size={14} className="animate-spin" />
                      <span>Dino está revisando tus números...</span>
                    </div>
                  </div>
                )}

                <div ref={listEndRef} />
              </>
            )}
          </div>

          {/* Error Banner */}
          <AnimatePresence>
            {errorBanner && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                className="mb-2 px-3 py-2 rounded-xl bg-neutral-200/80 dark:bg-[#1E1E22] border border-neutral-300/60 dark:border-white/10 text-xs text-neutral-800 dark:text-neutral-200 flex items-center justify-between gap-2 shrink-0"
              >
                <span>{errorBanner}</span>
                <button
                  type="button"
                  onClick={() => setErrorBanner(null)}
                  aria-label="Cerrar aviso"
                  className="p-0.5 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                >
                  <X size={14} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Chat Input Bar positioned cleanly above the unified bottom dock */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="shrink-0 pb-[108px] pt-1 space-y-2"
          >
            {messages.length > 0 && !sending && (
              <div className="flex justify-start">
                <button
                  type="button"
                  onClick={() => handleSend(currentSuggestion)}
                  className="max-w-full inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#161619] border border-neutral-200/70 dark:border-white/[0.08] hover:border-neutral-400 dark:hover:border-white/25 text-[11px] font-medium text-neutral-600 dark:text-neutral-300 transition-colors"
                >
                  <span className="truncate">{currentSuggestion}</span>
                  <ArrowUpRight size={12} className="text-neutral-400 shrink-0" />
                </button>
              </div>
            )}
            <div className="flex items-center gap-2 p-1.5 pl-3.5 rounded-2xl bg-white dark:bg-[#161619] border border-neutral-200/80 dark:border-white/[0.09] focus-within:border-neutral-400 dark:focus-within:border-white/25 shadow-sm transition-colors">
              <input
                ref={inputRef}
                type="text"
                value={localInput}
                onChange={(e) => setLocalInput(e.target.value)}
                disabled={sending}
                placeholder={listeningVoice ? 'Te escucho...' : 'Pregúntale o pídele algo a Dino...'}
                aria-label="Mensaje para Dino"
                className="flex-1 min-w-0 bg-transparent text-sm text-neutral-950 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 outline-none py-2"
              />
              <button
                type="button"
                onClick={toggleVoiceDictation}
                disabled={sending}
                aria-label={listeningVoice ? 'Detener dictado' : 'Dictar por voz'}
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                  listeningVoice
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 animate-pulse'
                    : 'text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/[0.08] hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {listeningVoice ? <MicOff size={17} /> : <Mic size={17} />}
              </button>
              <button
                type="submit"
                disabled={sending || !localInput.trim()}
                aria-label="Enviar mensaje"
                className="w-9 h-9 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center hover:opacity-90 transition-opacity disabled:opacity-30 shrink-0"
              >
                <ArrowUp size={17} strokeWidth={2.5} />
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default DinoWorkspace;
