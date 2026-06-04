import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import {
  fetchExchangeRates, detectCountryFromIP, getCurrencyForCountry,
  formatConvertedPrice, CURRENCIES, type CurrencyInfo,
} from '@/lib/currency';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';

interface CurrencyContextValue {
  currency: string;
  currencyInfo: CurrencyInfo;
  rates: Record<string, number>;
  ratesLoading: boolean;
  setCurrency: (code: string) => void;
  format: (inrCents: number) => string;
  convertFromINR: (inrCents: number) => number;
}

const CurrencyContext = createContext<CurrencyContextValue>({
  currency: 'INR',
  currencyInfo: CURRENCIES['INR'],
  rates: {},
  ratesLoading: true,
  setCurrency: () => {},
  format: (c) => `₹${(c / 100).toLocaleString('en-IN')}`,
  convertFromINR: (c) => c / 100,
});

const PREF_KEY = 'tyt_currency_pref';

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const [currency, setCurrencyState] = useState<string>(() => {
    return localStorage.getItem(PREF_KEY) ?? 'INR';
  });
  const [rates, setRates] = useState<Record<string, number>>({});
  const [ratesLoading, setRatesLoading] = useState(true);

  // Load exchange rates on mount
  useEffect(() => {
    fetchExchangeRates().then(r => { setRates(r); setRatesLoading(false); });
  }, []);

  // Auto-detect currency from IP if no preference saved
  useEffect(() => {
    if (localStorage.getItem(PREF_KEY)) return;
    // Try profile country first
    if (profile?.country) {
      const c = getCurrencyForCountry(profile.country);
      if (c) { setCurrencyState(c); return; }
    }
    // Fall back to IP detection
    detectCountryFromIP().then(cc => {
      if (cc) {
        const c = getCurrencyForCountry(cc);
        if (c) setCurrencyState(c);
      }
    });
  }, [profile?.country]);

  const setCurrency = useCallback((code: string) => {
    setCurrencyState(code);
    localStorage.setItem(PREF_KEY, code);
    // Persist to profile if logged in
    if (profile?.id) {
      supabase.from('profiles').update({ currency_preference: code } as Record<string, unknown>).eq('id', profile.id).then(() => {});
    }
  }, [profile?.id]);

  const format = useCallback((inrCents: number) => {
    return formatConvertedPrice(inrCents, currency, rates);
  }, [currency, rates]);

  const convertFromINR = useCallback((inrCents: number) => {
    if (currency === 'INR') return inrCents / 100;
    const rate = rates[currency] ?? 1;
    return (inrCents / 100) * rate;
  }, [currency, rates]);

  return (
    <CurrencyContext.Provider value={{
      currency,
      currencyInfo: CURRENCIES[currency] ?? CURRENCIES['USD'],
      rates,
      ratesLoading,
      setCurrency,
      format,
      convertFromINR,
    }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  return useContext(CurrencyContext);
}
