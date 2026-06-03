import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  realtime: {
    params: { eventsPerSecond: 10 },
  },
});

// ─── Shared price helper ────────────────────────────────────────────────────
export function formatPrice(cents: number, currency = 'INR'): string {
  const amount = cents / 100;
  if (currency === 'INR') return `₹${amount.toLocaleString('en-IN')}`;
  return amount.toLocaleString('en-US', { style: 'currency', currency });
}

export function priceToCents(amount: number): number {
  return Math.round(amount * 100);
}

// ─── Types matching the real Supabase schema ────────────────────────────────

export interface Profile {
  id: string;
  handle: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  location: string | null;
  phone: string | null;
  email: string | null;
  verified: boolean;
  rating: number;
  review_count: number;
  followers_count: number;
  following_count: number;
  total_sales: number;
  is_online: boolean;
  last_seen: string | null;
  dark_mode: boolean;
  referral_code: string | null;
  invited_by: string | null;
  status: string;
  is_admin: boolean;
  paypal_email: string | null;
  country: string | null;
  website: string | null;
  response_rate: number;
  trust_score: number;
  suspension_reason: string | null;
  suspended_at: string | null;
  wallet_balance_cents: number;
  // Privacy settings
  privacy_profile: 'everyone' | 'followers' | 'nobody';
  privacy_phone: 'everyone' | 'followers' | 'nobody';
  privacy_location: 'everyone' | 'followers' | 'nobody';
  privacy_online: 'everyone' | 'followers' | 'nobody';
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  icon: string | null;
  slug: string;
  sort_order: number;
}

export interface Product {
  id: string;
  seller_id: string;
  title: string;
  description: string;
  price_cents: number;
  original_price_cents: number | null;
  currency: string;
  category_id: string | null;
  condition: string;
  brand: string | null;
  size: string | null;
  color: string | null;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
  status: string;
  view_count: number;
  favorite_count: number;
  ordered_count: number;
  is_featured: boolean;
  is_boosted: boolean;
  boost_expires_at: string | null;
  is_negotiable: boolean;
  tags: string[] | null;
  stock: number;
  delivery_options: string[] | null;
  return_policy: string | null;
  attributes: Record<string, string> | null;
  created_at: string;
  updated_at: string;
  // Joined
  profiles?: Profile;
  product_images?: ProductImage[];
  is_favorited?: boolean;
}

export interface ProductImage {
  id: string;
  product_id: string;
  url: string;
  sort_order: number;
}

export interface Follow {
  follower_id: string;
  following_id: string;
  created_at: string;
}

export interface Review {
  id: string;
  order_id: string | null;
  reviewer_id: string;
  seller_id: string;
  product_id: string | null;
  rating: number;
  body: string | null;
  seller_reply: string | null;
  likes: number;
  created_at: string;
  profiles?: Profile;
}

export interface Chat {
  id: string;
  product_id: string | null;
  buyer_id: string;
  seller_id: string;
  last_message: string | null;
  last_message_at: string;
  buyer_unread: number;
  seller_unread: number;
  created_at: string;
  products?: Product;
  buyer?: Profile;
  seller?: Profile;
}

export type MessageKind = 'text' | 'image' | 'location' | 'offer';

export interface Message {
  id: string;
  chat_id: string;
  sender_id: string;
  kind: MessageKind;
  body: string;
  offer_cents: number | null;
  offer_status: 'pending' | 'accepted' | 'declined' | null;
  latitude: number | null;
  longitude: number | null;
  image_url: string | null;
  read_at: string | null;
  created_at: string;
  profiles?: Profile;
}

export interface Notification {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface Report {
  id: string;
  reporter_id: string;
  reported_user_id: string | null;
  product_id: string | null;
  reason: string;
  details: string | null;
  status: string;
  created_at: string;
}

export interface BlockedUser {
  id: string;
  blocker_id: string;
  blocked_id: string;
  created_at: string;
}

export interface Achievement {
  id: string;
  user_id: string;
  type: string;
  title: string;
  description: string | null;
  icon: string | null;
  earned_at: string;
}

export interface SellerVerification {
  id: string;
  user_id: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  updated_at: string;
}

export interface Order {
  id: string;
  buyer_id: string;
  seller_id: string;
  product_id: string;
  quantity: number;
  amount_cents: number;
  platform_fee_cents: number;
  seller_payout_cents: number;
  currency: string;
  status: 'pending' | 'awaiting_payment' | 'paid' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded' | 'disputed';
  paypal_order_id: string | null;
  paypal_capture_id: string | null;
  shipping_name: string | null;
  shipping_address: string | null;
  shipping_city: string | null;
  shipping_state: string | null;
  shipping_zip: string | null;
  shipping_country: string | null;
  notes: string | null;
  tracking_number: string | null;
  created_at: string;
  updated_at: string;
  buyer?: Profile;
  seller?: Profile;
  product?: Product;
}

export interface Appeal {
  id: string;
  user_id: string;
  suspension_reason: string | null;
  appeal_text: string;
  status: 'pending' | 'ai_reviewed' | 'approved' | 'rejected';
  ai_verdict: 'approve' | 'reject' | 'escalate' | null;
  ai_reasoning: string | null;
  admin_response: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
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

export interface WalletTx {
  id: string;
  user_id: string;
  type: 'topup' | 'withdrawal' | 'boost' | 'order_credit' | 'fee' | 'refund';
  amount_cents: number;
  status: 'pending' | 'completed' | 'failed';
  description: string | null;
  created_at: string;
}
