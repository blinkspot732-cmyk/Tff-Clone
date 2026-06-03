import { supabase } from '@/lib/supabase';

export interface Wallet {
  id: string;
  user_id: string;
  balance_cents: number;
  currency: string;
  paypal_email: string | null;
  total_earned_cents: number;
  total_withdrawn_cents: number;
  created_at: string;
}

export interface WalletTransaction {
  id: string;
  user_id: string;
  type: 'topup' | 'withdrawal' | 'boost' | 'order_credit' | 'fee' | 'refund';
  amount_cents: number;
  reference: string | null;
  paystack_reference: string | null;
  paypal_payout_id: string | null;
  status: 'pending' | 'completed' | 'failed';
  description: string | null;
  created_at: string;
}

export interface BoostTier {
  id: string;
  name: string;
  slug: string;
  description: string;
  price_cents: number;
  duration_hours: number;
  priority: number;
  badge_label: string;
  features: string[];
  is_active: boolean;
}

export async function getWallet(): Promise<Wallet | null> {
  const { data } = await supabase.from('seller_wallets').select('*').single();
  return data as Wallet | null;
}

export async function getTransactions(limit = 30): Promise<WalletTransaction[]> {
  const { data } = await supabase
    .from('wallet_transactions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  return (data ?? []) as WalletTransaction[];
}

export async function getBoostTiers(): Promise<BoostTier[]> {
  const { data } = await supabase.from('boost_tiers').select('*').eq('is_active', true).order('priority');
  return (data ?? []) as BoostTier[];
}

export async function applyBoost(productId: string, tierSlug: string): Promise<{ success: boolean; error?: string; expires_at?: string }> {
  const { data, error } = await supabase.rpc('apply_boost_from_wallet', {
    p_product_id: productId,
    p_tier_slug: tierSlug,
  });
  if (error) return { success: false, error: error.message };
  return data as { success: boolean; error?: string; expires_at?: string };
}

export async function initiateTopup(amountCents: number): Promise<{ success: boolean; authorization_url?: string; error?: string }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { success: false, error: 'Not signed in' };

  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/paystack-initiate`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ amount_cents: amountCents }),
  });
  return res.json();
}

export async function initiateWithdrawal(amountCents: number, paypalEmail: string): Promise<{ success: boolean; payout_id?: string; net_usd?: string; error?: string }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { success: false, error: 'Not signed in' };

  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/seller-withdraw`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ amount_cents: amountCents, paypal_email: paypalEmail }),
  });
  return res.json();
}

export async function updatePayPalEmail(email: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  await supabase.from('seller_wallets').update({ paypal_email: email }).eq('user_id', user.id);
}
