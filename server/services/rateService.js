import NodeCache from 'node-cache';

// Cache current rates for 10 minutes; historical series for 60 minutes (useClones: false saves CPU/RAM)
const rateCache = new NodeCache({ stdTTL: 600, useClones: false });
const historyCache = new NodeCache({ stdTTL: 3600, useClones: false });

const FETCH_TIMEOUT_MS = 6000;
const FALLBACK_TTL_SECONDS = 30;

let inFlightRatesPromise = null;
let inFlightHistoryPromise = null;

async function fetchJsonWithTimeout(url, timeoutMs = FETCH_TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) {
            throw new Error(`HTTP ${res.status} from ${url}`);
        }
        return await res.json();
    } catch (err) {
        clearTimeout(timer);
        throw err;
    }
}

export function findClosestOnOrBefore(series, targetYMD) {
    if (!Array.isArray(series) || series.length === 0) return null;
    // Series from ve.dolarapi.com is sorted ascending by fecha (YYYY-MM-DD)
    let best = null;
    for (let i = 0; i < series.length; i++) {
        const entry = series[i];
        if (!entry?.fecha || typeof entry.promedio !== 'number') continue;
        if (entry.fecha <= targetYMD) {
            best = entry;
        } else {
            break;
        }
    }
    return best;
}

export const rateService = {
    async getRates() {
        const cachedRates = rateCache.get('exchange_rates');
        if (cachedRates) {
            return cachedRates;
        }

        // Deduplicate concurrent cold fetches (prevents cache stampede against ve.dolarapi.com)
        if (inFlightRatesPromise) {
            return inFlightRatesPromise;
        }

        inFlightRatesPromise = (async () => {
            try {
                const [bcvData, paraData, euroData] = await Promise.all([
                    fetchJsonWithTimeout('https://ve.dolarapi.com/v1/dolares/oficial'),
                    fetchJsonWithTimeout('https://ve.dolarapi.com/v1/dolares/paralelo'),
                    fetchJsonWithTimeout('https://ve.dolarapi.com/v1/euros/oficial'),
                ]);

                const bcvPrice = Number(bcvData?.promedio) > 0 ? Number(bcvData.promedio) : 396.37;
                const euroPrice = Number(euroData?.promedio) > 0 ? Number(euroData.promedio) : 470.28;
                const usdtPrice = Number(paraData?.promedio) > 0 ? Number(paraData.promedio) : 538.00;

                const rates = {
                    bcv: bcvPrice,
                    euro: euroPrice,
                    usdt: usdtPrice,
                    updatedAt: new Date()
                };

                rateCache.set('exchange_rates', rates);
                return rates;
            } catch (error) {
                console.error('Error fetching exchange rates in backend:', error.message);
                const fallback = {
                    bcv: 396.37,
                    euro: 470.28,
                    usdt: 538.00,
                    updatedAt: new Date(),
                    isFallback: true
                };
                // Short negative cache prevents hammering an unreachable upstream on every request
                rateCache.set('exchange_rates', fallback, FALLBACK_TTL_SECONDS);
                return fallback;
            } finally {
                inFlightRatesPromise = null;
            }
        })();

        return inFlightRatesPromise;
    },

    async getHistoricalDataset() {
        const cached = historyCache.get('historical_series');
        if (cached) return cached;

        if (inFlightHistoryPromise) {
            return inFlightHistoryPromise;
        }

        inFlightHistoryPromise = (async () => {
            try {
                const [bcvRaw, paraRaw, euroRaw] = await Promise.all([
                    fetchJsonWithTimeout('https://ve.dolarapi.com/v1/historicos/dolares/oficial', 8000).catch(() => []),
                    fetchJsonWithTimeout('https://ve.dolarapi.com/v1/historicos/dolares/paralelo', 8000).catch(() => []),
                    fetchJsonWithTimeout('https://ve.dolarapi.com/v1/historicos/euros/oficial', 8000).catch(() => []),
                ]);

                const sortAsc = (arr) =>
                    Array.isArray(arr)
                        ? arr
                            .filter((x) => x && typeof x.fecha === 'string' && typeof x.promedio === 'number')
                            .sort((a, b) => a.fecha.localeCompare(b.fecha))
                        : [];

                const dataset = {
                    bcv: sortAsc(bcvRaw),
                    usdt: sortAsc(paraRaw),
                    euro: sortAsc(euroRaw),
                };

                if (dataset.bcv.length > 0) {
                    historyCache.set('historical_series', dataset);
                }
                return dataset;
            } finally {
                inFlightHistoryPromise = null;
            }
        })();

        return inFlightHistoryPromise;
    },

    async getRatesByDate(dateYMD) {
        const todayYMD = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Caracas',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(new Date());

        if (!dateYMD || dateYMD >= todayYMD) {
            const current = await this.getRates();
            return {
                date: todayYMD,
                bcv: current.bcv,
                euro: current.euro,
                usdt: current.usdt,
                effectiveDate: todayYMD,
                hasUsdt: true,
                isToday: true,
            };
        }

        const dataset = await this.getHistoricalDataset();
        const bcvMatch = findClosestOnOrBefore(dataset.bcv, dateYMD);
        const euroMatch = findClosestOnOrBefore(dataset.euro, dateYMD);
        const usdtMatch = findClosestOnOrBefore(dataset.usdt, dateYMD);

        if (!bcvMatch && !euroMatch && !usdtMatch) {
            return {
                date: dateYMD,
                bcv: null,
                euro: null,
                usdt: null,
                effectiveDate: null,
                hasUsdt: false,
                isToday: false,
                notFound: true,
            };
        }

        return {
            date: dateYMD,
            bcv: bcvMatch ? Number(bcvMatch.promedio.toFixed(2)) : null,
            euro: euroMatch ? Number(euroMatch.promedio.toFixed(2)) : null,
            usdt: usdtMatch ? Number(usdtMatch.promedio.toFixed(2)) : null,
            bcvDate: bcvMatch?.fecha || null,
            euroDate: euroMatch?.fecha || null,
            usdtDate: usdtMatch?.fecha || null,
            effectiveDate: bcvMatch?.fecha || euroMatch?.fecha || usdtMatch?.fecha || dateYMD,
            hasUsdt: Boolean(usdtMatch),
            isToday: false,
        };
    },
};
