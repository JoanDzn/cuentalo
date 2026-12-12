import { ExpenseAnalysis, AdvisorReport, Transaction, Wallet, RateData } from "../types";
import { authService } from "./authService";
import { getVenezuelaTodayYMD } from "../utils/financeUtils";

// Backend API URL
const resolveBaseUrl = () => {
  const configured = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
  if (configured && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured) && typeof window !== 'undefined' && !['localhost', '127.0.0.1'].includes(window.location.hostname)) {
    return '';
  }
  return configured;
};
const BASE_URL = resolveBaseUrl();
const API_URL = `${BASE_URL}/api`;

const fetchAiWithAuth = async (url: string, body: unknown): Promise<Response> => {
  const makeHeaders = (token: string | null): Record<string, string> => ({
    "Content-Type": "application/json",
    ...authService.getAuthHeaders(token)
  });

  const token = await authService.getValidAccessToken();
  let response = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: makeHeaders(token),
    body: JSON.stringify(body)
  });

  if (response.status === 401) {
    const refreshed = await authService.refreshAccessToken();
    if (refreshed) {
      response = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: makeHeaders(refreshed),
        body: JSON.stringify(body)
      });
    }
  }

  return response;
};

const mapToExpenseAnalysis = (data: any): ExpenseAnalysis => {
  const fallbackDate = getVenezuelaTodayYMD();
  return {
    amount: Number(data?.amount) || 0,
    currency: data?.currency === 'VES' ? 'VES' : 'USD',
    category: data?.category || 'Otros',
    description: data?.description || 'Movimiento financiero',
    date: data?.date || fallbackDate,
    type: data?.type === 'income' ? 'income' : 'expense',
    rate_type: data?.rate_type ?? null,
    wallet_hint: data?.wallet_hint ?? data?.bank ?? null,
    reference: data?.reference ?? null,
    bank: data?.bank ?? null,
    payment_method: data?.payment_method ?? null,
    is_invalid: Boolean(data?.is_invalid),
  };
};

export const parseExpenseLocally = (transcript: string): ExpenseAnalysis | null => {
  const raw = (transcript || '').trim();
  if (!raw) return null;

  // Match numbers like 2.014,50 | 15,50 | 15.50 | 2000
  const numMatch = raw.match(/(?:\$|bs\.?|usd|usdt|eur|€)?\s*(\d{1,3}(?:\.\d{3})+,\d{1,2}|\d+(?:[.,]\d{1,2})?)/i);
  if (!numMatch) return null;

  let numStr = numMatch[1];
  if (numStr.includes('.') && numStr.includes(',')) {
    // Venezuelan format: 2.014,50 -> 2014.50
    numStr = numStr.replace(/\./g, '').replace(',', '.');
  } else if (numStr.includes(',')) {
    numStr = numStr.replace(',', '.');
  }
  const amount = parseFloat(numStr);
  if (!amount || amount <= 0 || Number.isNaN(amount)) return null;

  const normalized = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const isIncome = /\b(ingreso|recibi|cobre|gane|sueldo|salario|quincena|me pagaron|deposito|entrada|venta|vendi|abono)\b/.test(normalized);
  const type: 'income' | 'expense' = isIncome ? 'income' : 'expense';

  const isVES = /\b(bs\.?|bolivar(?:es)?|ves|pago\s*movil|pagomovil)\b/.test(normalized);
  const isUSDT = /\b(usdt|tether|binance)\b/.test(normalized);
  const isEUR = /\b(eur|euros?)\b|€/.test(normalized);

  const currency: 'USD' | 'VES' = isVES ? 'VES' : 'USD';
  const rate_type: 'bcv' | 'euro' | 'usdt' | null = isVES
    ? 'bcv'
    : isUSDT
      ? 'usdt'
      : isEUR
        ? 'euro'
        : null;

  let category = type === 'income' ? 'Ingresos' : 'Otros';
  if (/\b(ahorro|ahorre|guardar)\b/.test(normalized)) {
    category = 'Ahorro';
  } else if (/\b(recibo|factura|servicio|hidrocapital|hidrolago|mensualidad)\b.*\bagua\b|\b(luz|internet|wifi|telefono|saldo|digitel|movistar|cantv|inter|netflix|spotify|corriente|electricidad|pago de agua|servicio de agua)\b/.test(normalized)) {
    category = 'Servicios';
  } else if (/\b(pizza|comida|almuerzo|cena|desayuno|cafe|mercado|super|pan|pollo|carne|empanada|arepa|hamburguesa|restaurante|helado|refresco|botella de agua|agua mineral)\b/.test(normalized)) {
    category = 'Comida';
  } else if (/\b(uber|taxi|ridery|yummy|gasolina|pasaje|bus|metro|transporte)\b/.test(normalized)) {
    category = 'Transporte';
  } else if (/\b(agua)\b/.test(normalized)) {
    category = 'Servicios';
  } else if (/\b(alquiler|renta|condominio|casa|vivienda)\b/.test(normalized)) {
    category = 'Hogar';
  } else if (/\b(farmacia|medicina|doctor|medico|consulta)\b/.test(normalized)) {
    category = 'Salud';
  }

  const walletPatterns: Array<[RegExp, string]> = [
    [/\bbinance\b/, 'binance'],
    [/\bzelle\b/, 'zelle'],
    [/\bbanesco\b/, 'banesco'],
    [/\bmercantil\b/, 'mercantil'],
    [/\b(provincial|bbva)\b/, 'provincial'],
    [/\b(bdv|banco de venezuela|venezuela)\b/, 'bdv'],
    [/\bbnc\b/, 'bnc'],
    [/\bbancamiga\b/, 'bancamiga'],
    [/\befectivo\s*bs\b/, 'efectivo bs'],
    [/\befectivo\s*usd\b/, 'efectivo usd'],
    [/\befectivo\b/, 'efectivo'],
  ];
  const wallet_hint = walletPatterns.find(([re]) => re.test(normalized))?.[1] ?? null;

  const cleaned = raw
    .replace(numMatch[0], ' ')
    .replace(/\b(gast[eé]|pagu[eé]|compr[eé]|recib[ií]|cobr[eé]|gan[eé]|anota|registra|ingreso|gasto|d[oó]lares?|dolares?|usd|usdt|bs\.?|bol[ií]vares?|ves|euros?|eur)\b/gi, ' ')
    .replace(/[$€]/g, ' ')
    .replace(/\b(en|de|por|con|el|la|los|las|un|una|mi|del)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const description = cleaned
    ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
    : raw.slice(0, 60);

  return {
    amount,
    currency,
    category,
    description,
    date: getVenezuelaTodayYMD(),
    type,
    rate_type,
    wallet_hint,
    reference: null,
    bank: wallet_hint,
    payment_method: null,
    is_invalid: false,
  };
};

/**
 * High-confidence zero-token local fast-path detector.
 * Returns true only for single, unambiguous commands with digit amounts and no relative dates or multi-item complexity.
 */
export const canUseLocalExpenseFastPath = (transcript: string): boolean => {
  const raw = (transcript || '').trim();
  if (!raw || raw.length > 110) return false;

  const normalized = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // Defer to Gemini if relative dates, written-out numbers, references, or transfers are present
  if (/\b(ayer|antier|anteayer|manana|lunes|martes|miercoles|jueves|viernes|sabado|domingo|hace\s+\d+|semana pasada|mes pasado|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/.test(normalized)) {
    return false;
  }
  if (/\b(transfiere|transferi|pase|mover|ref|referencia|operacion)\b/.test(normalized)) {
    return false;
  }

  // Must have exactly one numeric token (avoid "15 en pizza y 10 en taxi" or "2 pizzas de 10")
  const allNumbers = raw.match(/\d{1,3}(?:\.\d{3})+,\d{1,2}|\d+(?:[.,]\d{1,2})?/g) || [];
  if (allNumbers.length !== 1) return false;

  // Require clear financial intent (currency marker or action verb) so random phrases with numbers go to Gemini
  const hasCurrencyMarker = /[$€]|\b(usd|usdt|bs\.?|bolivar(?:es)?|ves|dolar(?:es)?|euro(?:s)?|eur)\b/.test(normalized);
  const hasActionVerb = /\b(gaste|pague|compre|recibi|cobre|gane|ingreso|gasto|ahorre|me pagaron|deposito|venta|vendi|anota|registra|abono)\b/.test(normalized);
  if (!hasCurrencyMarker && !hasActionVerb) return false;

  // Avoid written multipliers like "10 mil" or "2 millones"
  if (/\b(mil|millon|millones|cientos?|docena|mitad|medio)\b/.test(normalized)) return false;

  const local = parseExpenseLocally(raw);
  return Boolean(local && local.amount > 0 && local.description.trim().length >= 2);
};

export const parseExpenseVoiceCommand = async (transcript: string): Promise<ExpenseAnalysis> => {
  try {
    const response = await fetchAiWithAuth(`${API_URL}/ai/parse`, { transcript });

    if (response.status === 429) {
      const local = parseExpenseLocally(transcript);
      if (local) return local;
      let errMsg = "La IA está muy solicitada, espera unos segundos e intenta de nuevo.";
      try { const err = await response.json(); if (err.message) errMsg = err.message; } catch { }
      throw new Error(errMsg);
    }

    if (!response.ok) {
      const local = parseExpenseLocally(transcript);
      if (local) return local;
      let errMsg = `Error del servidor (${response.status})`;
      try {
        const err = await response.json();
        if (err.message) errMsg = err.message;
      } catch { }
      throw new Error(errMsg);
    }

    const data = await response.json();
    return mapToExpenseAnalysis(data);

  } catch (error: any) {
    const local = parseExpenseLocally(transcript);
    if (local) return local;
    console.error("AI Service Error:", error);
    throw new Error(error.message || "No se pudo conectar con el servidor de IA.");
  }
};

export const parseExpenseWithGemini = parseExpenseVoiceCommand;

export const analyzeReceiptImage = async (imageBase64: string): Promise<ExpenseAnalysis> => {
  try {
    const response = await fetchAiWithAuth(`${API_URL}/ai/analyze-image`, { image: imageBase64 });

    if (!response.ok) {
      let errMsg = `Error de imagen (${response.status})`;
      try {
        const err = await response.json();
        if (err.message) errMsg = err.message;
      } catch { }
      throw new Error(errMsg);
    }

    const data = await response.json();
    return mapToExpenseAnalysis(data);

  } catch (error: any) {
    console.error("AI Image Analysis Error:", error);
    throw new Error(error.message || "No se pudo analizar la imagen.");
  }
};

export interface FinancialAdvisorPayload {
  transactions: Transaction[];
  wallets?: Wallet[];
  rates?: RateData | null;
  month?: string;
  forceRefresh?: boolean;
}

export const getFinancialAdvisorReport = async (
  payload: FinancialAdvisorPayload
): Promise<AdvisorReport> => {
  try {
    const response = await fetchAiWithAuth(`${API_URL}/ai/advisor`, payload);

    if (!response.ok) {
      let errMsg = `Error al generar reporte (${response.status})`;
      try {
        const err = await response.json();
        if (err.message) errMsg = err.message;
      } catch { }
      throw new Error(errMsg);
    }

    const data = await response.json();
    return {
      summary: data?.summary || "Análisis financiero mensual.",
      totalIncomeUsd: Number(data?.totalIncomeUsd) || 0,
      totalExpenseUsd: Number(data?.totalExpenseUsd) || 0,
      savingsRate: Number(data?.savingsRate) || 0,
      topCategories: Array.isArray(data?.topCategories) ? data.topCategories : [],
      recommendations: Array.isArray(data?.recommendations) ? data.recommendations : [],
      anomalies: Array.isArray(data?.anomalies) ? data.anomalies : [],
      exchangeGapInsight: data?.exchangeGapInsight || undefined,
      generatedByAi: Boolean(data?.generatedByAi),
    };
  } catch (error: any) {
    console.error("AI Advisor Error:", error);
    throw new Error(error.message || "No se pudo obtener el análisis del Consejero IA.");
  }
};
