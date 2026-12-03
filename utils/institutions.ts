import { Currency, WalletType } from '../types';

export interface InstitutionPreset {
  code: string;
  name: string;
  shortName?: string;
  bankCode?: string; // Código SUDEBAN 4 dígitos
  category: 'bank' | 'crypto' | 'cash';
  defaultCurrency: Currency;
  logo: string;
  logoBg?: string; // Fondo sutil para contrastar logos oscuros/blancos
  keywords: string[];
}

export const VENEZUELA_BANKS: InstitutionPreset[] = [
  // Bancos públicos y privados de Venezuela (SUDEBAN)
  { code: 'bdv', name: 'Banco de Venezuela', shortName: 'BDV', bankCode: '0102', category: 'bank', defaultCurrency: 'VES', logo: '/logos/bdv.png', logoBg: '#FFFFFF', keywords: ['bdv', '0102', 'banco de venezuela', 'banco venezuela', 'venezuela', 'bdvenlinea', 'pago movil', 'pagomovil'] },
  { code: 'banesco', name: 'Banesco', bankCode: '0134', category: 'bank', defaultCurrency: 'VES', logo: '/logos/banesco.png', logoBg: '#FFFFFF', keywords: ['0134', 'banesco', 'banco banesco', 'banesco banco universal', 'banesco venezuela'] },
  { code: 'mercantil', name: 'Mercantil', bankCode: '0105', category: 'bank', defaultCurrency: 'VES', logo: '/logos/mercantil.png', logoBg: '#FFFFFF', keywords: ['0105', 'mercantil', 'banco mercantil', 'mercantil banco universal', 'mercantil venezuela', 'tpago'] },
  { code: 'provincial', name: 'BBVA Provincial', shortName: 'Provincial', bankCode: '0108', category: 'bank', defaultCurrency: 'VES', logo: '/logos/provincial.png', logoBg: '#FFFFFF', keywords: ['0108', 'bbva', 'provincial', 'banco provincial', 'banco bbva', 'banco bbva provincial', 'bilbao vizcaya', 'dinero rapido'] },
  { code: 'bnc', name: 'BNC', shortName: 'BNC', bankCode: '0191', category: 'bank', defaultCurrency: 'VES', logo: '/logos/bnc.png', logoBg: '#FFFFFF', keywords: ['0191', 'bnc', 'banco nacional de credito', 'nacional de credito', 'bnc banco nacional de credito', 'banco bnc'] },
  { code: 'bancamiga', name: 'Bancamiga', bankCode: '0172', category: 'bank', defaultCurrency: 'VES', logo: '/logos/bancamiga.png', logoBg: '#FFFFFF', keywords: ['0172', 'bancamiga', 'banco bancamiga', 'bancamiga banco universal'] },
  { code: 'bancaribe', name: 'Bancaribe', bankCode: '0114', category: 'bank', defaultCurrency: 'VES', logo: '/logos/bancaribe.png', logoBg: '#FFFFFF', keywords: ['0114', 'bancaribe', 'banco del caribe', 'banco caribe', 'caribe', 'banco bancaribe'] },
  { code: 'bfc', name: 'BFC Banco Fondo Común', shortName: 'BFC', bankCode: '0151', category: 'bank', defaultCurrency: 'VES', logo: '/logos/bfc.png', logoBg: '#FFFFFF', keywords: ['0151', 'bfc', 'banco fondo comun', 'fondo comun', 'bfc fondo comun'] },
  { code: 'exterior', name: 'Banco Exterior', bankCode: '0115', category: 'bank', defaultCurrency: 'VES', logo: '/logos/exterior.png', logoBg: '#FFFFFF', keywords: ['0115', 'exterior', 'banco exterior'] },
  { code: 'plaza', name: 'Banco Plaza', bankCode: '0138', category: 'bank', defaultCurrency: 'VES', logo: '/logos/plaza.png', logoBg: '#FFFFFF', keywords: ['0138', 'plaza', 'banco plaza', 'tu banco plaza'] },
  { code: 'venezolano', name: 'Venezolano de Crédito', shortName: 'BVC', bankCode: '0104', category: 'bank', defaultCurrency: 'VES', logo: '/logos/venezolano.png', logoBg: '#FFFFFF', keywords: ['0104', 'bvc', 'banco venezolano de credito', 'venezolano de credito', 'banco venezolano'] },
  { code: 'tesoro', name: 'Banco del Tesoro', bankCode: '0163', category: 'bank', defaultCurrency: 'VES', logo: '/logos/tesoro.svg', logoBg: '#0B3D91', keywords: ['0163', 'tesoro', 'banco del tesoro', 'banco tesoro', 'bt'] },
  { code: 'bdt', name: 'Banco Digital de los Trabajadores', shortName: 'BDT', bankCode: '0175', category: 'bank', defaultCurrency: 'VES', logo: '/logos/bdt.png', logoBg: '#FFFFFF', keywords: ['0175', 'bdt', 'banco digital de los trabajadores', 'banco bicentenario', 'bicentenario', 'bicentenario del pueblo', 'banco de los trabajadores', 'trabajadores'] },
  { code: 'activo', name: 'Banco Activo', bankCode: '0171', category: 'bank', defaultCurrency: 'VES', logo: '/logos/activo.png', logoBg: '#FFFFFF', keywords: ['0171', 'activo', 'banco activo', 'activo banco universal'] },
  { code: 'caroni', name: 'Banco Caroní', bankCode: '0128', category: 'bank', defaultCurrency: 'VES', logo: '/logos/caroni.png', logoBg: '#FFFFFF', keywords: ['0128', 'caroni', 'banco caroni', 'banco del caroni'] },
  { code: 'sofitasa', name: 'Banco Sofitasa', bankCode: '0137', category: 'bank', defaultCurrency: 'VES', logo: '/logos/sofitasa.png', logoBg: '#FFFFFF', keywords: ['0137', 'sofitasa', 'banco sofitasa'] },
  { code: 'cienporciento', name: '100% Banco', bankCode: '0156', category: 'bank', defaultCurrency: 'VES', logo: '/logos/cienporciento.png', logoBg: '#FFFFFF', keywords: ['0156', '100%', '100', 'cien', 'cien por ciento', '100 por ciento', 'cienporciento', 'banco 100', '100 banco', 'banco cien por ciento'] },
  { code: 'delsur', name: 'DelSur Banco', bankCode: '0157', category: 'bank', defaultCurrency: 'VES', logo: '/logos/delsur.svg', logoBg: '#0E7C52', keywords: ['0157', 'delsur', 'del sur', 'banco del sur', 'banco delsur', 'delsur banco universal'] },
  { code: 'bancrecer', name: 'Bancrecer', bankCode: '0168', category: 'bank', defaultCurrency: 'VES', logo: '/logos/bancrecer.png', logoBg: '#FFFFFF', keywords: ['0168', 'bancrecer', 'banco bancrecer', 'bancrecer banco microfinanciero', 'banco de desarrollo'] },
  { code: 'r4', name: 'R4 Banco Microfinanciero', shortName: 'R4 / Mi Banco', bankCode: '0169', category: 'bank', defaultCurrency: 'VES', logo: '/logos/r4.svg', logoBg: '#1D4ED8', keywords: ['0169', 'r4', 'banco r4', 'r4 banco', 'mi banco', 'mibanco', 'banco mi banco', 'microfinanciero'] },
  { code: 'banplus', name: 'Banplus', bankCode: '0174', category: 'bank', defaultCurrency: 'VES', logo: '/logos/banplus.png', logoBg: '#FFFFFF', keywords: ['0174', 'banplus', 'banco banplus', 'banplus banco universal'] },
  { code: 'banfanb', name: 'BANFANB', shortName: 'BANFANB', bankCode: '0177', category: 'bank', defaultCurrency: 'VES', logo: '/logos/banfanb.svg', logoBg: '#14532D', keywords: ['0177', 'banfanb', 'fanb', 'banco de la fuerza armada', 'banco de la fuerza armada nacional bolivariana', 'banco fuerza armada', 'fuerza armada', 'banco fanb', 'banco militar'] },
  { code: 'n58', name: 'N58 Banco Digital', shortName: 'N58', bankCode: '0178', category: 'bank', defaultCurrency: 'VES', logo: '/logos/n58.png', logoBg: '#FFFFFF', keywords: ['0178', 'n58', 'banco n58', 'n58 banco digital', 'banco digital n58', 'numero 58'] },
  { code: 'agricola', name: 'Banco Agrícola', shortName: 'BAV', bankCode: '0166', category: 'bank', defaultCurrency: 'VES', logo: '/logos/agricola.svg', logoBg: '#15803D', keywords: ['0166', 'agricola', 'bav', 'banco agricola', 'banco agricola de venezuela'] },

  // Bancos y cuentas USD internacionales usadas en Venezuela
  { code: 'zelle', name: 'Zelle', category: 'bank', defaultCurrency: 'USD', logo: '/logos/zelle.svg', logoBg: '#FFFFFF', keywords: ['zelle', 'usd', 'usa', 'dolares'] },
  { code: 'banesco_pa', name: 'Banesco Panamá', category: 'bank', defaultCurrency: 'USD', logo: '/logos/banesco_pa.png', logoBg: '#FFFFFF', keywords: ['banesco panama', 'banesco pa', 'panama', 'usd', 'dolares'] },
  { code: 'mercantil_pa', name: 'Mercantil Panamá', category: 'bank', defaultCurrency: 'USD', logo: '/logos/mercantil_pa.png', logoBg: '#FFFFFF', keywords: ['mercantil panama', 'mercantil pa', 'mony', 'panama', 'usd', 'dolares'] },
  { code: 'facebank', name: 'Facebank', category: 'bank', defaultCurrency: 'USD', logo: '/logos/facebank.png', logoBg: '#FFFFFF', keywords: ['facebank', 'face bank', 'puerto rico', 'usd', 'dolares'] },
  { code: 'zinli', name: 'Zinli', category: 'bank', defaultCurrency: 'USD', logo: '/logos/zinli.png', logoBg: '#FFFFFF', keywords: ['zinli', 'visa', 'tarjeta zinli', 'usd', 'dolares'] },
  { code: 'wally', name: 'Wally', category: 'bank', defaultCurrency: 'USD', logo: '/logos/wally.png', logoBg: '#FFFFFF', keywords: ['wally', 'wallytech', 'wally tech', 'wally banesco', 'mastercard', 'usd', 'dolares'] },
  { code: 'paypal', name: 'PayPal', category: 'bank', defaultCurrency: 'USD', logo: '/logos/paypal.svg', logoBg: '#FFFFFF', keywords: ['paypal', 'pay pal', 'usd', 'dolares'] },
  { code: 'wise', name: 'Wise', category: 'bank', defaultCurrency: 'USD', logo: '/logos/wise.svg', logoBg: '#163300', keywords: ['wise', 'transferwise', 'transfer wise', 'usd', 'eur', 'dolares'] },
  { code: 'payoneer', name: 'Payoneer', category: 'bank', defaultCurrency: 'USD', logo: '/logos/payoneer.svg', logoBg: '#FFFFFF', keywords: ['payoneer', 'usd', 'dolares'] },
  { code: 'airtm', name: 'AirTM', category: 'bank', defaultCurrency: 'USD', logo: '/logos/airtm.png', logoBg: '#FFFFFF', keywords: ['airtm', 'air tm', 'usdc', 'usd', 'dolares'] },
  { code: 'bofa', name: 'Bank of America', shortName: 'BofA', category: 'bank', defaultCurrency: 'USD', logo: '/logos/bofa.svg', logoBg: '#FFFFFF', keywords: ['bofa', 'boa', 'bank of america', 'banco de america', 'banco america', 'usa', 'usd', 'dolares'] },
  { code: 'chase', name: 'Chase', category: 'bank', defaultCurrency: 'USD', logo: '/logos/chase.svg', logoBg: '#FFFFFF', keywords: ['chase', 'chase bank', 'banco chase', 'jpmorgan', 'jp morgan', 'jpmorgan chase', 'usa', 'usd', 'dolares'] },
];

export const CRYPTO_PLATFORMS: InstitutionPreset[] = [
  { code: 'binance', name: 'Binance', category: 'crypto', defaultCurrency: 'USD', logo: '/logos/binance.svg', logoBg: '#181A20', keywords: ['binance', 'binance pay', 'usdt', 'p2p', 'bnb', 'btc'] },
  { code: 'eldorado', name: 'El Dorado', category: 'crypto', defaultCurrency: 'USD', logo: '/logos/eldorado.png', logoBg: '#FFFFFF', keywords: ['el dorado', 'eldorado', 'dorado', 'usdt', 'p2p'] },
  { code: 'bybit', name: 'Bybit', category: 'crypto', defaultCurrency: 'USD', logo: '/logos/bybit.png', logoBg: '#181A20', keywords: ['bybit', 'by bit', 'usdt', 'p2p'] },
  { code: 'okx', name: 'OKX', category: 'crypto', defaultCurrency: 'USD', logo: '/logos/okx.svg', logoBg: '#111111', keywords: ['okx', 'okex', 'usdt', 'p2p'] },
  { code: 'kontigo', name: 'Kontigo', category: 'crypto', defaultCurrency: 'USD', logo: '/logos/kontigo.png', logoBg: '#FFFFFF', keywords: ['kontigo', 'usdc', 'usdt'] },
  { code: 'kucoin', name: 'KuCoin', category: 'crypto', defaultCurrency: 'USD', logo: '/logos/kucoin.svg', logoBg: '#181A20', keywords: ['kucoin', 'ku coin', 'usdt'] },
  { code: 'bitget', name: 'Bitget', category: 'crypto', defaultCurrency: 'USD', logo: '/logos/bitget.png', logoBg: '#FFFFFF', keywords: ['bitget', 'bit get', 'usdt'] },
  { code: 'kraken', name: 'Kraken', category: 'crypto', defaultCurrency: 'USD', logo: '/logos/kraken.png', logoBg: '#FFFFFF', keywords: ['kraken', 'kraken pro', 'usdt'] },
  { code: 'coinbase', name: 'Coinbase', category: 'crypto', defaultCurrency: 'USD', logo: '/logos/coinbase.svg', logoBg: '#FFFFFF', keywords: ['coinbase', 'coin base', 'coinbase wallet', 'usdc', 'usdt'] },
  { code: 'metamask', name: 'MetaMask', category: 'crypto', defaultCurrency: 'USD', logo: '/logos/metamask.png', logoBg: '#FFFFFF', keywords: ['metamask', 'meta mask', 'wallet', 'web3', 'eth'] },
  { code: 'trustwallet', name: 'Trust Wallet', category: 'crypto', defaultCurrency: 'USD', logo: '/logos/trustwallet.png', logoBg: '#FFFFFF', keywords: ['trust', 'trust wallet', 'trustwallet', 'usdt', 'trc20'] },
  { code: 'phantom', name: 'Phantom', category: 'crypto', defaultCurrency: 'USD', logo: '/logos/phantom.png', logoBg: '#FFFFFF', keywords: ['phantom', 'phantom wallet', 'solana', 'sol', 'usdc'] },
  { code: 'exodus', name: 'Exodus', category: 'crypto', defaultCurrency: 'USD', logo: '/logos/exodus.png', logoBg: '#181A20', keywords: ['exodus', 'exodus wallet', 'wallet'] },
  { code: 'ledger', name: 'Ledger', category: 'crypto', defaultCurrency: 'USD', logo: '/logos/ledger.png', logoBg: '#111111', keywords: ['ledger', 'ledger live', 'ledger nano', 'cold wallet', 'hardware'] },
  { code: 'tether', name: 'Tether (USDT)', shortName: 'USDT', category: 'crypto', defaultCurrency: 'USD', logo: '/logos/tether.svg', logoBg: '#181A20', keywords: ['tether', 'tether usdt', 'usdt', 'trc20', 'erc20'] },
  { code: 'bitso', name: 'Bitso', category: 'crypto', defaultCurrency: 'USD', logo: '/logos/bitso.png', logoBg: '#FFFFFF', keywords: ['bitso', 'usdt'] },
];

export const ALL_INSTITUTIONS: InstitutionPreset[] = [
  ...VENEZUELA_BANKS,
  ...CRYPTO_PLATFORMS,
];

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const compact = (s: string) => normalize(s).replace(/\s+/g, '');

const STOP_WORDS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'en', 'of']);

const TOKEN_ALIASES: Record<string, string> = {
  bco: 'banco',
  bcos: 'banco',
  vzla: 'venezuela',
  vzl: 'venezuela',
  cto: 'credito',
  nac: 'nacional',
  pa: 'panama',
  pr: 'puerto rico',
  eeuu: 'usa',
  dls: 'dolares',
};

// Generic descriptors allowed in searchInstitutions, excluded from automatic logo guessing in findInstitution
const GENERIC_FIND_KEYWORDS = new Set([
  'banco', 'bank', 'cuenta', 'usd', 'ves', 'eur', 'usdt', 'usdc', 'usa', 'btc', 'eth', 'sol', 'bnb',
  'dolares', 'bolivares', 'wallet', 'billetera', 'crypto', 'cripto', 'exchange', 'p2p',
  'visa', 'mastercard', 'hardware', 'cold wallet', 'pago movil', 'pagomovil', 'panama', 'puerto rico',
  'web3', 'trc20', 'erc20', 'microfinanciero',
]);

const expandQuery = (rawQuery: string): { normalized: string; compactStr: string; tokens: string[] } => {
  const baseTokens = normalize(rawQuery)
    .split(' ')
    .filter(Boolean)
    .flatMap((token) => (TOKEN_ALIASES[token] || token).split(' '));
  const normalized = baseTokens.join(' ');
  const compactStr = normalized.replace(/\s+/g, '');
  const meaningful = baseTokens.filter((t) => !STOP_WORDS.has(t));
  return {
    normalized,
    compactStr,
    tokens: meaningful.length > 0 ? meaningful : baseTokens,
  };
};

export function findInstitution(institutionCode?: string | null, walletName?: string | null): InstitutionPreset | null {
  if (institutionCode) {
    const byCode = ALL_INSTITUTIONS.find((i) => i.code === institutionCode.toLowerCase());
    if (byCode) return byCode;
  }
  if (walletName) {
    const n = normalize(walletName);
    const nc = compact(walletName);
    if (!n) return null;

    const exact = ALL_INSTITUTIONS.find((i) => {
      if (normalize(i.name) === n || compact(i.name) === nc) return true;
      if (i.shortName && (normalize(i.shortName) === n || compact(i.shortName) === nc)) return true;
      return i.keywords.some((kw) => {
        const k = normalize(kw);
        return !GENERIC_FIND_KEYWORDS.has(k) && (k === n || k.replace(/\s+/g, '') === nc);
      });
    });
    if (exact) return exact;

    const partial = ALL_INSTITUTIONS.find((i) => {
      const iName = normalize(i.name);
      const iCompact = iName.replace(/\s+/g, '');
      if (iName.length >= 3 && n.includes(iName)) return true;
      if (n.length >= 4 && !GENERIC_FIND_KEYWORDS.has(n) && iName.includes(n)) return true;
      if (iCompact.length >= 4 && nc.includes(iCompact)) return true;
      return i.keywords.some((kw) => {
        const k = normalize(kw);
        if (GENERIC_FIND_KEYWORDS.has(k) || k.length < 4) return false;
        const kc = k.replace(/\s+/g, '');
        return n.includes(k) || (kc.length >= 4 && nc.includes(kc));
      });
    });
    if (partial) return partial;
  }
  return null;
}

export const POPULAR_BANK_CODES = ['bdv', 'banesco'] as const;
export const POPULAR_CRYPTO_CODES = ['binance', 'eldorado'] as const;

export function getPopularInstitutions(
  category: 'bank' | 'crypto',
  includeCode?: string | null
): InstitutionPreset[] {
  const list = category === 'crypto' ? CRYPTO_PLATFORMS : VENEZUELA_BANKS;
  const codes: readonly string[] = category === 'crypto' ? POPULAR_CRYPTO_CODES : POPULAR_BANK_CODES;
  const popular = codes
    .map((code) => list.find((i) => i.code === code))
    .filter((i): i is InstitutionPreset => Boolean(i));

  if (includeCode && !popular.some((i) => i.code === includeCode)) {
    const extra = list.find((i) => i.code === includeCode);
    if (extra) return [extra, ...popular.slice(0, codes.length - 1)];
  }
  return popular;
}

function scoreInstitutionMatch(
  item: InstitutionPreset,
  q: string,
  qCompact: string,
  tokens: string[]
): number {
  const primaryFields = [item.code, item.bankCode, item.shortName, item.name]
    .filter((v): v is string => Boolean(v))
    .map(normalize)
    .filter(Boolean);
  const keywordFields = item.keywords.map(normalize).filter(Boolean);
  const allFields = [...primaryFields, ...keywordFields];

  const primaryCompact = primaryFields.map((f) => f.replace(/\s+/g, ''));
  const keywordCompact = keywordFields.map((f) => f.replace(/\s+/g, ''));

  if (primaryFields.some((f) => f === q) || primaryCompact.some((f) => f === qCompact)) return 100;
  if (keywordFields.some((f) => f === q) || keywordCompact.some((f) => f === qCompact)) return 90;

  if (
    primaryFields.some((f) => f.startsWith(q)) ||
    (qCompact.length >= 2 && primaryCompact.some((f) => f.startsWith(qCompact)))
  ) {
    return 85;
  }
  if (
    keywordFields.some((f) => f.startsWith(q)) ||
    (qCompact.length >= 2 && keywordCompact.some((f) => f.startsWith(qCompact)))
  ) {
    return 75;
  }

  if (
    primaryFields.some((f) => f.includes(q)) ||
    (qCompact.length >= 2 && primaryCompact.some((f) => f.includes(qCompact)))
  ) {
    return 65;
  }
  if (
    keywordFields.some((f) => f.includes(q)) ||
    (qCompact.length >= 2 && keywordCompact.some((f) => f.includes(qCompact)))
  ) {
    return 55;
  }

  // Order-free multi-token matching across all aliases + implicit category descriptor
  const ownCorpus = allFields.join(' ');
  const ownCompact = allFields.map((f) => f.replace(/\s+/g, ''));
  const categoryDescriptor =
    item.category === 'crypto' ? 'crypto cripto wallet billetera exchange' : 'banco bank cuenta';
  const fullCorpus = `${ownCorpus} ${categoryDescriptor}`;

  const tokenMatches = (token: string, corpus: string, compactList: string[]) =>
    corpus.includes(token) || (token.length >= 3 && compactList.some((c) => c.includes(token)));

  if (tokens.length > 0 && tokens.every((t) => tokenMatches(t, fullCorpus, ownCompact))) {
    let score = 30;
    if (tokens.every((t) => tokenMatches(t, ownCorpus, ownCompact))) score += 15;
    if (primaryFields.some((f) => f.startsWith(tokens[0]))) score += 5;
    return score;
  }

  return 0;
}

export function searchInstitutions(category: 'bank' | 'crypto', query: string): InstitutionPreset[] {
  const list = category === 'crypto' ? CRYPTO_PLATFORMS : VENEZUELA_BANKS;
  const { normalized, compactStr, tokens } = expandQuery(query);
  if (!normalized) return list;

  return list
    .map((item, idx) => ({ item, idx, score: scoreInstitutionMatch(item, normalized, compactStr, tokens) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx))
    .map((entry) => entry.item);
}

export function formatWalletBalance(balance: number, currency: Currency, type?: WalletType): string {
  if (type === 'crypto') {
    return `${balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT`;
  }
  if (currency === 'VES') {
    return `${balance.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs`;
  }
  return `$${balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
