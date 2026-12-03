import React from 'react';
import { RateType, RateData } from '../types';

const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes
const MAX_HISTORICAL_CACHE_ENTRIES = 60;
const HISTORICAL_LS_PREFIX = 'cuentalo_hist_rate_';

let ratesCache: RateData | null = null;
let lastFetchTime = 0;
let inFlightRatesPromise: Promise<RateData> | null = null;

const resolveRatesApiBase = () => {
    const configured = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
    return configured &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured) &&
        typeof window !== 'undefined' &&
        !['localhost', '127.0.0.1'].includes(window.location.hostname)
        ? ''
        : configured;
};

const fetchAllRates = async (): Promise<RateData> => {
    try {
        const apiUrl = resolveRatesApiBase();
        const res = await fetch(`${apiUrl}/api/rates`);
        if (!res.ok) throw new Error('Failed to fetch backend rates');
        const data = await res.json();

        return {
            bcv: Number(data.bcv) || 341.74,
            euro: Number(data.euro) || 395.0,
            usdt: Number(data.usdt) || 500.0,
        };
    } catch (error) {
        console.error('Error fetching exchange rates from backend:', error);
        return {
            bcv: 341.74,
            euro: 395.0,
            usdt: 500.0,
        };
    }
};

/**
 * Gets all current exchange rates with TTL caching and in-flight deduplication
 */
export const getAllRates = async (): Promise<RateData> => {
    const now = Date.now();
    if (ratesCache && (now - lastFetchTime) < CACHE_DURATION) {
        return ratesCache;
    }

    if (inFlightRatesPromise) {
        return inFlightRatesPromise;
    }

    inFlightRatesPromise = fetchAllRates()
        .then((fresh) => {
            ratesCache = fresh;
            lastFetchTime = Date.now();
            return fresh;
        })
        .finally(() => {
            inFlightRatesPromise = null;
        });

    return inFlightRatesPromise;
};

export const getRateValue = async (rateType: RateType): Promise<number> => {
    const rates = await getAllRates();
    if (!rateType) return rates.bcv;
    return rates[rateType];
};

export interface HistoricalRateResult {
    date: string;
    bcv: number | null;
    euro: number | null;
    usdt: number | null;
    effectiveDate?: string | null;
    bcvDate?: string | null;
    euroDate?: string | null;
    usdtDate?: string | null;
    hasUsdt?: boolean;
    isToday?: boolean;
    notFound?: boolean;
}

const historicalCache = new Map<string, HistoricalRateResult>();
const inFlightHistoricalPromises = new Map<string, Promise<HistoricalRateResult>>();

function setBoundedHistoricalCache(dateYMD: string, data: HistoricalRateResult) {
    if (historicalCache.size >= MAX_HISTORICAL_CACHE_ENTRIES) {
        const oldestKey = historicalCache.keys().next().value;
        if (oldestKey) historicalCache.delete(oldestKey);
    }
    historicalCache.set(dateYMD, data);
    try {
        localStorage.setItem(`${HISTORICAL_LS_PREFIX}${dateYMD}`, JSON.stringify(data));
    } catch {
        // Ignore storage quota errors
    }
}

export const getRatesByDate = async (dateYMD: string): Promise<HistoricalRateResult> => {
    if (historicalCache.has(dateYMD)) {
        return historicalCache.get(dateYMD)!;
    }

    try {
        const persisted = localStorage.getItem(`${HISTORICAL_LS_PREFIX}${dateYMD}`);
        if (persisted) {
            const parsed = JSON.parse(persisted) as HistoricalRateResult;
            if (parsed && parsed.date === dateYMD && !parsed.isToday) {
                historicalCache.set(dateYMD, parsed);
                return parsed;
            }
        }
    } catch {
        // Ignore corrupted cache entry
    }

    const existingPromise = inFlightHistoricalPromises.get(dateYMD);
    if (existingPromise) return existingPromise;

    const promise = (async () => {
        const apiUrl = resolveRatesApiBase();
        const res = await fetch(`${apiUrl}/api/rates/history?date=${encodeURIComponent(dateYMD)}`);
        if (!res.ok) {
            throw new Error('No se pudieron cargar las tasas para esa fecha');
        }
        const data: HistoricalRateResult = await res.json();
        if (!data.isToday && !data.notFound) {
            setBoundedHistoricalCache(dateYMD, data);
        }
        return data;
    })().finally(() => {
        inFlightHistoricalPromises.delete(dateYMD);
    });

    inFlightHistoricalPromises.set(dateYMD, promise);
    return promise;
};

/**
 * React hook for accessing exchange rates
 */
export const useExchangeRates = () => {
    const [rates, setRates] = React.useState<RateData | null>(() => ratesCache);
    const [loading, setLoading] = React.useState(() => !ratesCache);

    React.useEffect(() => {
        let cancelled = false;
        const loadRates = async () => {
            if (!ratesCache) setLoading(true);
            const freshRates = await getAllRates();
            if (!cancelled) {
                setRates(freshRates);
                setLoading(false);
            }
        };

        loadRates();
        const interval = setInterval(loadRates, CACHE_DURATION);

        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, []);

    return { rates, loading };
};
