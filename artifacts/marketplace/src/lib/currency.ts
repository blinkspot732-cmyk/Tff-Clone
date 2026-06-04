export interface CurrencyInfo {
  code: string;
  symbol: string;
  name: string;
  locale: string;
  decimals: number;
}

export const CURRENCIES: Record<string, CurrencyInfo> = {
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US', decimals: 2 },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', locale: 'de-DE', decimals: 2 },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB', decimals: 2 },
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', locale: 'en-IN', decimals: 2 },
  AED: { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham', locale: 'ar-AE', decimals: 2 },
  SAR: { code: 'SAR', symbol: '﷼', name: 'Saudi Riyal', locale: 'ar-SA', decimals: 2 },
  QAR: { code: 'QAR', symbol: 'ر.ق', name: 'Qatari Riyal', locale: 'ar-QA', decimals: 2 },
  KWD: { code: 'KWD', symbol: 'د.ك', name: 'Kuwaiti Dinar', locale: 'ar-KW', decimals: 3 },
  BHD: { code: 'BHD', symbol: '.د.ب', name: 'Bahraini Dinar', locale: 'ar-BH', decimals: 3 },
  OMR: { code: 'OMR', symbol: 'ر.ع.', name: 'Omani Rial', locale: 'ar-OM', decimals: 3 },
  NGN: { code: 'NGN', symbol: '₦', name: 'Nigerian Naira', locale: 'en-NG', decimals: 2 },
  GHS: { code: 'GHS', symbol: '₵', name: 'Ghanaian Cedi', locale: 'en-GH', decimals: 2 },
  KES: { code: 'KES', symbol: 'KSh', name: 'Kenyan Shilling', locale: 'en-KE', decimals: 2 },
  ZAR: { code: 'ZAR', symbol: 'R', name: 'South African Rand', locale: 'en-ZA', decimals: 2 },
  EGP: { code: 'EGP', symbol: 'E£', name: 'Egyptian Pound', locale: 'ar-EG', decimals: 2 },
  TZS: { code: 'TZS', symbol: 'TSh', name: 'Tanzanian Shilling', locale: 'sw-TZ', decimals: 0 },
  UGX: { code: 'UGX', symbol: 'USh', name: 'Ugandan Shilling', locale: 'en-UG', decimals: 0 },
  ETB: { code: 'ETB', symbol: 'Br', name: 'Ethiopian Birr', locale: 'am-ET', decimals: 2 },
  BRL: { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', locale: 'pt-BR', decimals: 2 },
  MXN: { code: 'MXN', symbol: '$', name: 'Mexican Peso', locale: 'es-MX', decimals: 2 },
  COP: { code: 'COP', symbol: '$', name: 'Colombian Peso', locale: 'es-CO', decimals: 0 },
  ARS: { code: 'ARS', symbol: '$', name: 'Argentine Peso', locale: 'es-AR', decimals: 2 },
  CLP: { code: 'CLP', symbol: '$', name: 'Chilean Peso', locale: 'es-CL', decimals: 0 },
  PEN: { code: 'PEN', symbol: 'S/', name: 'Peruvian Sol', locale: 'es-PE', decimals: 2 },
  CAD: { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', locale: 'en-CA', decimals: 2 },
  AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', locale: 'en-AU', decimals: 2 },
  NZD: { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', locale: 'en-NZ', decimals: 2 },
  SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', locale: 'en-SG', decimals: 2 },
  MYR: { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', locale: 'ms-MY', decimals: 2 },
  PHP: { code: 'PHP', symbol: '₱', name: 'Philippine Peso', locale: 'en-PH', decimals: 2 },
  THB: { code: 'THB', symbol: '฿', name: 'Thai Baht', locale: 'th-TH', decimals: 2 },
  IDR: { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', locale: 'id-ID', decimals: 0 },
  VND: { code: 'VND', symbol: '₫', name: 'Vietnamese Dong', locale: 'vi-VN', decimals: 0 },
  PKR: { code: 'PKR', symbol: 'Rs', name: 'Pakistani Rupee', locale: 'ur-PK', decimals: 2 },
  BDT: { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka', locale: 'bn-BD', decimals: 2 },
  NPR: { code: 'NPR', symbol: 'Rs', name: 'Nepali Rupee', locale: 'ne-NP', decimals: 2 },
  LKR: { code: 'LKR', symbol: 'Rs', name: 'Sri Lankan Rupee', locale: 'si-LK', decimals: 2 },
  MMK: { code: 'MMK', symbol: 'K', name: 'Myanmar Kyat', locale: 'my-MM', decimals: 0 },
  KHR: { code: 'KHR', symbol: '៛', name: 'Cambodian Riel', locale: 'km-KH', decimals: 0 },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', locale: 'ja-JP', decimals: 0 },
  CNY: { code: 'CNY', symbol: '¥', name: 'Chinese Yuan', locale: 'zh-CN', decimals: 2 },
  KRW: { code: 'KRW', symbol: '₩', name: 'South Korean Won', locale: 'ko-KR', decimals: 0 },
  HKD: { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', locale: 'zh-HK', decimals: 2 },
  TWD: { code: 'TWD', symbol: 'NT$', name: 'New Taiwan Dollar', locale: 'zh-TW', decimals: 2 },
  TRY: { code: 'TRY', symbol: '₺', name: 'Turkish Lira', locale: 'tr-TR', decimals: 2 },
  ILS: { code: 'ILS', symbol: '₪', name: 'Israeli Shekel', locale: 'he-IL', decimals: 2 },
  CHF: { code: 'CHF', symbol: 'Fr', name: 'Swiss Franc', locale: 'de-CH', decimals: 2 },
  SEK: { code: 'SEK', symbol: 'kr', name: 'Swedish Krona', locale: 'sv-SE', decimals: 2 },
  NOK: { code: 'NOK', symbol: 'kr', name: 'Norwegian Krone', locale: 'nb-NO', decimals: 2 },
  DKK: { code: 'DKK', symbol: 'kr', name: 'Danish Krone', locale: 'da-DK', decimals: 2 },
  PLN: { code: 'PLN', symbol: 'zł', name: 'Polish Zloty', locale: 'pl-PL', decimals: 2 },
  CZK: { code: 'CZK', symbol: 'Kč', name: 'Czech Koruna', locale: 'cs-CZ', decimals: 2 },
  HUF: { code: 'HUF', symbol: 'Ft', name: 'Hungarian Forint', locale: 'hu-HU', decimals: 0 },
  RUB: { code: 'RUB', symbol: '₽', name: 'Russian Ruble', locale: 'ru-RU', decimals: 2 },
  UAH: { code: 'UAH', symbol: '₴', name: 'Ukrainian Hryvnia', locale: 'uk-UA', decimals: 2 },
  RON: { code: 'RON', symbol: 'lei', name: 'Romanian Leu', locale: 'ro-RO', decimals: 2 },
  BGN: { code: 'BGN', symbol: 'лв', name: 'Bulgarian Lev', locale: 'bg-BG', decimals: 2 },
  HRK: { code: 'HRK', symbol: 'kn', name: 'Croatian Kuna', locale: 'hr-HR', decimals: 2 },
  GEL: { code: 'GEL', symbol: '₾', name: 'Georgian Lari', locale: 'ka-GE', decimals: 2 },
  AMD: { code: 'AMD', symbol: '֏', name: 'Armenian Dram', locale: 'hy-AM', decimals: 0 },
  UZS: { code: 'UZS', symbol: 'soʻm', name: 'Uzbek Som', locale: 'uz-UZ', decimals: 0 },
  KZT: { code: 'KZT', symbol: '₸', name: 'Kazakhstani Tenge', locale: 'kk-KZ', decimals: 2 },
  MOP: { code: 'MOP', symbol: 'P', name: 'Macanese Pataca', locale: 'zh-MO', decimals: 2 },
  MUR: { code: 'MUR', symbol: 'Rs', name: 'Mauritian Rupee', locale: 'en-MU', decimals: 2 },
  MAD: { code: 'MAD', symbol: 'د.م.', name: 'Moroccan Dirham', locale: 'ar-MA', decimals: 2 },
  TND: { code: 'TND', symbol: 'د.ت', name: 'Tunisian Dinar', locale: 'ar-TN', decimals: 3 },
  DZD: { code: 'DZD', symbol: 'د.ج', name: 'Algerian Dinar', locale: 'ar-DZ', decimals: 2 },
  XOF: { code: 'XOF', symbol: 'CFA', name: 'West African CFA', locale: 'fr-SN', decimals: 0 },
  XAF: { code: 'XAF', symbol: 'FCFA', name: 'Central African CFA', locale: 'fr-CM', decimals: 0 },
};

// Country code → currency code mapping
export const COUNTRY_CURRENCY: Record<string, string> = {
  US: 'USD', GB: 'GBP', DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR', NL: 'EUR',
  BE: 'EUR', AT: 'EUR', PT: 'EUR', FI: 'EUR', IE: 'EUR', GR: 'EUR', SK: 'EUR',
  SI: 'EUR', LV: 'EUR', LT: 'EUR', EE: 'EUR', LU: 'EUR', MT: 'EUR', CY: 'EUR',
  IN: 'INR', AE: 'AED', SA: 'SAR', QA: 'QAR', KW: 'KWD', BH: 'BHD', OM: 'OMR',
  NG: 'NGN', GH: 'GHS', KE: 'KES', ZA: 'ZAR', EG: 'EGP', TZ: 'TZS', UG: 'UGX',
  ET: 'ETB', RW: 'RWF', ZM: 'ZMW', MZ: 'MZN', TN: 'TND', MA: 'MAD', DZ: 'DZD',
  SN: 'XOF', CI: 'XOF', CM: 'XAF', CD: 'XAF', MU: 'MUR',
  BR: 'BRL', MX: 'MXN', CO: 'COP', AR: 'ARS', CL: 'CLP', PE: 'PEN',
  VE: 'USD', EC: 'USD', PA: 'USD', DO: 'USD', GT: 'GTQ', CR: 'CRC',
  CA: 'CAD', AU: 'AUD', NZ: 'NZD', SG: 'SGD', MY: 'MYR', PH: 'PHP',
  TH: 'THB', ID: 'IDR', VN: 'VND', PK: 'PKR', BD: 'BDT', NP: 'NPR',
  LK: 'LKR', MM: 'MMK', KH: 'KHR', JP: 'JPY', CN: 'CNY', KR: 'KRW',
  HK: 'HKD', TW: 'TWD', TR: 'TRY', IL: 'ILS', CH: 'CHF', SE: 'SEK',
  NO: 'NOK', DK: 'DKK', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RU: 'RUB',
  UA: 'UAH', RO: 'RON', BG: 'BGN', HR: 'HRK', GE: 'GEL', AM: 'AMD',
  UZ: 'UZS', KZ: 'KZT', MO: 'MOP',
};

const RATES_KEY = 'tyt_fx_rates';
const RATES_TTL = 3600 * 1000; // 1 hour

interface RatesCache {
  base: string;
  rates: Record<string, number>;
  ts: number;
}

// Fallback rates (approximate, INR base, as of mid-2025)
const FALLBACK_RATES_FROM_INR: Record<string, number> = {
  USD: 0.012, EUR: 0.011, GBP: 0.0094, INR: 1, AED: 0.044, SAR: 0.045,
  QAR: 0.044, KWD: 0.0037, BHD: 0.0045, OMR: 0.0046, NGN: 19.2, GHS: 0.18,
  KES: 1.55, ZAR: 0.22, EGP: 0.58, TZS: 31.5, UGX: 44.5, ETB: 1.38,
  BRL: 0.066, MXN: 0.21, COP: 49.5, ARS: 12.8, CLP: 11.5, PEN: 0.046,
  CAD: 0.0163, AUD: 0.0182, NZD: 0.0198, SGD: 0.016, MYR: 0.056, PHP: 0.69,
  THB: 0.43, IDR: 195, VND: 302, PKR: 3.37, BDT: 1.32, NPR: 1.6, LKR: 3.8,
  MMK: 25, KHR: 48.5, JPY: 1.86, CNY: 0.087, KRW: 16.8, HKD: 0.094,
  TWD: 0.39, TRY: 0.42, ILS: 0.044, CHF: 0.011, SEK: 0.126, NOK: 0.13,
  DKK: 0.082, PLN: 0.048, CZK: 0.28, HUF: 4.4, RUB: 1.1, UAH: 0.51,
  RON: 0.054, BGN: 0.021, HRK: 0.082, GEL: 0.033, AMD: 4.7, UZS: 153,
  KZT: 6.1, MOP: 0.097, MUR: 0.055, MAD: 0.12, TND: 0.038, DZD: 1.62,
  XOF: 7.2, XAF: 7.2,
};

export async function fetchExchangeRates(): Promise<Record<string, number>> {
  try {
    const cached = localStorage.getItem(RATES_KEY);
    if (cached) {
      const c: RatesCache = JSON.parse(cached);
      if (Date.now() - c.ts < RATES_TTL) return c.rates;
    }
  } catch { /* ignore */ }

  try {
    const res = await fetch('https://api.exchangerate-api.com/v4/latest/INR', { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const data = await res.json();
      const rates: Record<string, number> = data.rates ?? {};
      try {
        localStorage.setItem(RATES_KEY, JSON.stringify({ base: 'INR', rates, ts: Date.now() } as RatesCache));
      } catch { /* ignore */ }
      return rates;
    }
  } catch { /* fall through to backup */ }

  // Second attempt: open.er-api.com (free, no key)
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/INR', { signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const data = await res.json();
      const rates: Record<string, number> = data.rates ?? {};
      try {
        localStorage.setItem(RATES_KEY, JSON.stringify({ base: 'INR', rates, ts: Date.now() } as RatesCache));
      } catch { /* ignore */ }
      return rates;
    }
  } catch { /* fall through */ }

  return FALLBACK_RATES_FROM_INR;
}

// Convert from INR cents to display currency
export function convertFromINR(inrCents: number, toCurrency: string, rates: Record<string, number>): number {
  if (toCurrency === 'INR') return inrCents / 100;
  const rate = rates[toCurrency] ?? FALLBACK_RATES_FROM_INR[toCurrency] ?? 1;
  return (inrCents / 100) * rate;
}

export function formatCurrency(amount: number, currencyCode: string): string {
  const info = CURRENCIES[currencyCode] ?? CURRENCIES['USD'];
  try {
    return new Intl.NumberFormat(info.locale, {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: info.decimals,
      maximumFractionDigits: info.decimals,
    }).format(amount);
  } catch {
    return `${info.symbol}${amount.toFixed(info.decimals)}`;
  }
}

export function formatConvertedPrice(inrCents: number, toCurrency: string, rates: Record<string, number>): string {
  const amount = convertFromINR(inrCents, toCurrency, rates);
  return formatCurrency(amount, toCurrency);
}

export async function detectCountryFromIP(): Promise<string | null> {
  try {
    const res = await fetch('https://ipapi.co/json/', { signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const data = await res.json();
      return data.country_code as string ?? null;
    }
  } catch { /* ignore */ }
  try {
    const res = await fetch('https://api.ipbase.com/v1/json/', { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const data = await res.json();
      return data.country_code as string ?? null;
    }
  } catch { /* ignore */ }
  return null;
}

export function getCurrencyForCountry(countryCode: string): string {
  return COUNTRY_CURRENCY[countryCode.toUpperCase()] ?? 'USD';
}

export const POPULAR_CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'AED', 'SAR', 'NGN', 'GHS', 'KES', 'ZAR', 'BRL', 'CAD', 'AUD', 'SGD', 'MYR', 'PHP', 'JPY', 'CNY', 'KRW', 'TRY', 'PKR', 'BDT'];
