export type TransactionType = 'expense' | 'income';
export type Currency = 'USD' | 'VES';
export type RateType = 'bcv' | 'euro' | 'usdt' | null;
export interface RateData {
  bcv: number;
  euro: number;
  usdt: number;
}

export type WalletType = 'bank' | 'crypto' | 'cash' | 'ewallet' | 'other';

export interface Wallet {
  id: string;
  name: string;
  type: WalletType;
  currency: Currency;
  initialBalance: number;
  currentBalance?: number;
  color: string;
  icon: string;
  institutionCode?: string | null;
  isDefault?: boolean;
  transactionCount?: number;
}

export interface Transaction {
  id: string;
  description: string;
  amount: number; // Stored in USD
  category: string;
  date: string; // ISO String YYYY-MM-DD
  type: TransactionType;
  originalAmount?: number;
  originalCurrency?: Currency;
  rateType?: RateType; // Type of exchange rate used
  rateValue?: number; // Actual rate value at time of transaction
  tags?: string[]; // Tags for categorization (Software Mode)
  paymentMethod?: 'cash' | 'bank' | 'card' | 'crypto' | 'other'; // Method of payment (Software Mode)
  walletId?: string | null; // Linked wallet / account ID
  createdAt?: string; // Precision timestamp
}

export interface ExpenseAnalysis {
  amount: number;
  currency: Currency;
  category: string;
  description: string;
  date: string; // ISO YYYY-MM-DD
  type: TransactionType;
  rate_type?: RateType; // Rate type detected from voice command
  wallet_hint?: string | null; // Suggested wallet/bank name (e.g. "Banco de Venezuela", "Binance")
  reference?: string | null; // Payment reference number (Pago Móvil / Zelle / Binance)
  bank?: string | null; // Bank or platform detected in receipt
  payment_method?: 'cash' | 'bank' | 'card' | 'crypto' | 'other' | null;
  is_invalid?: boolean; // Flag if command is not a financial transaction
}

export interface AdvisorReport {
  summary: string;
  totalIncomeUsd: number;
  totalExpenseUsd: number;
  savingsRate: number;
  topCategories: { category: string; amount: number; percentage: number }[];
  recommendations: string[];
  anomalies: string[];
  exchangeGapInsight?: string;
  generatedByAi: boolean;
}

export interface DinoExecutedAction {
  actionId: string;
  toolName: string;
  kind: 'transaction' | 'transfer' | 'wallet' | 'budget' | 'recurring' | 'goal' | 'memory';
  title: string;
  subtitle: string;
  amountLabel: string;
  direction: 'income' | 'expense' | 'neutral';
  status: 'executed' | 'undone';
  canUndo: boolean;
  createdAt?: string;
}

export interface DinoPendingAction {
  actionId: string;
  toolName: string;
  title: string;
  description: string;
  details: { label: string; value: string }[];
  status: 'pending' | 'confirmed' | 'cancelled';
  resolvedText?: string;
  createdAt?: string;
}

export interface DinoCard {
  type: 'metrics' | 'categories' | 'wallets' | 'simulation' | 'transactions' | 'budget';
  title: string;
  subtitle?: string;
  data: any;
}

export interface DinoMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: 'ai' | 'local' | 'system';
  actions: DinoExecutedAction[];
  pendingActions: DinoPendingAction[];
  cards: DinoCard[];
  createdAt: string;
}

export enum AppState {
  IDLE = 'IDLE',
  LISTENING = 'LISTENING',
  TYPING = 'TYPING',
  PROCESSING = 'PROCESSING',
  SUCCESS = 'SUCCESS',
  ERROR = 'ERROR'
}

export interface FinancialHealthAnswer {
  questionId: string;
  answer: string | number;
}

export interface FinancialHealthTest {
  completed: boolean;
  answers: FinancialHealthAnswer[];
  score?: number;
  completedAt?: string;
}

export interface RecurringTransaction {
  id: string;
  name: string;
  amount: number;
  day: number; // 1-31
  type: TransactionType;
  category?: string;
  period?: string; // format: YYYY-MM
}

export interface SavingsMission {
  id: string;
  code?: string;
  title: string;
  description: string;
  tip: string;
  targetAmount?: number;
  currentProgress: number;
  targetProgress: number; // 0-100
  status: 'locked' | 'active' | 'completed';
  type: 'days' | 'amount' | 'habit';
  icon: string;
}

export interface UserSettings {
  theme?: 'light' | 'dark';
}

export interface UserData {
  transactions: Transaction[];
  savingsMissions: SavingsMission[];
  recurringTransactions: RecurringTransaction[] | undefined;
  wallets?: Wallet[];
  settings?: UserSettings;
}

export interface BudgetCategory {
  name: string;
  assignedAmount: number;
}

export interface Budget {
  id?: string;
  month: string; // YYYY-MM
  expectedIncome: number;
  categories: BudgetCategory[];
}