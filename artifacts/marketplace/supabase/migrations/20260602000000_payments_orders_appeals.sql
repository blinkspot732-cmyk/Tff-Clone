-- ============================================================
-- PAYMENTS, ORDERS, WALLET, BOOSTS, APPEALS MIGRATION
-- ============================================================

-- ─── Add columns to profiles FIRST (needed by policies below) ─
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS suspension_reason text,
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz,
  ADD COLUMN IF NOT EXISTS wallet_balance_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_suspended boolean NOT NULL DEFAULT false;

-- ─── Seller Wallets ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.seller_wallets (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  balance_cents integer NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
  currency text NOT NULL DEFAULT 'INR',
  paypal_email text,
  paypal_merchant_id text,
  paypal_refresh_token_enc text,
  total_earned_cents integer NOT NULL DEFAULT 0,
  total_withdrawn_cents integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_seller_wallets_user ON public.seller_wallets(user_id);
ALTER TABLE public.seller_wallets ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='seller_wallets' AND policyname='wallet_own') THEN
    CREATE POLICY "wallet_own" ON public.seller_wallets FOR ALL USING (auth.uid() = user_id);
  END IF;
END $$;

-- Auto-create wallet when profile is created
CREATE OR REPLACE FUNCTION public.create_wallet_for_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.seller_wallets (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
DROP TRIGGER IF EXISTS trg_create_wallet ON public.profiles;
CREATE TRIGGER trg_create_wallet
  AFTER INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.create_wallet_for_user();

-- Backfill wallets for existing users
INSERT INTO public.seller_wallets (user_id)
  SELECT id FROM public.profiles
  ON CONFLICT (user_id) DO NOTHING;

-- ─── Wallet Transactions ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.wallet_transactions (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('topup','withdrawal','boost','order_credit','fee','refund')),
  amount_cents integer NOT NULL,
  reference text,
  paystack_reference text,
  paypal_payout_id text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','failed')),
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_user ON public.wallet_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_status ON public.wallet_transactions(status);
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='wallet_transactions' AND policyname='wallet_tx_own') THEN
    CREATE POLICY "wallet_tx_own" ON public.wallet_transactions FOR ALL USING (auth.uid() = user_id);
  END IF;
END $$;

-- ─── Boost Tiers ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.boost_tiers (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  price_cents integer NOT NULL,
  duration_hours integer NOT NULL,
  priority integer NOT NULL DEFAULT 1,
  badge_label text,
  features text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.boost_tiers ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='boost_tiers' AND policyname='boost_tiers_read') THEN
    CREATE POLICY "boost_tiers_read" ON public.boost_tiers FOR SELECT USING (true);
  END IF;
END $$;
INSERT INTO public.boost_tiers (name, slug, description, price_cents, duration_hours, priority, badge_label, features) VALUES
  ('Basic Boost', 'basic', 'Get noticed with 1.5x visibility boost', 9900, 24, 2, 'Boosted', ARRAY['1.5x visibility', 'Boosted badge', '24 hours']),
  ('Standard Boost', 'standard', '2x visibility for 2 days', 19900, 48, 3, 'Hot', ARRAY['2x visibility', 'Hot badge', '48 hours', 'Priority search']),
  ('Premium Boost', 'premium', '3x visibility for 3 days', 49900, 72, 4, 'Premium', ARRAY['3x visibility', 'Premium badge', '72 hours', 'Priority search', 'Category highlight']),
  ('Featured', 'featured', '5x visibility for 7 days + homepage placement', 99900, 168, 5, 'Featured', ARRAY['5x visibility', 'Featured badge', '7 days', 'Homepage placement', 'Top search results', 'Push notification'])
ON CONFLICT (slug) DO UPDATE SET
  price_cents = EXCLUDED.price_cents, duration_hours = EXCLUDED.duration_hours, priority = EXCLUDED.priority;

-- ─── Product Boosts ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.product_boosts (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  tier_id uuid NOT NULL REFERENCES public.boost_tiers(id),
  wallet_tx_id uuid REFERENCES public.wallet_transactions(id),
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','expired','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_product_boosts_product ON public.product_boosts(product_id);
CREATE INDEX IF NOT EXISTS idx_product_boosts_expires ON public.product_boosts(expires_at);
ALTER TABLE public.product_boosts ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='product_boosts' AND policyname='boosts_seller') THEN
    CREATE POLICY "boosts_seller" ON public.product_boosts FOR ALL USING (auth.uid() = seller_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='product_boosts' AND policyname='boosts_read') THEN
    CREATE POLICY "boosts_read" ON public.product_boosts FOR SELECT USING (true);
  END IF;
END $$;

-- ─── Orders ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  platform_fee_cents integer NOT NULL DEFAULT 0,
  seller_payout_cents integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'USD',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','awaiting_payment','paid','processing','shipped','delivered','cancelled','refunded','disputed')),
  paypal_order_id text,
  paypal_capture_id text,
  shipping_name text,
  shipping_address text,
  shipping_city text,
  shipping_state text,
  shipping_zip text,
  shipping_country text,
  notes text,
  tracking_number text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_orders_buyer ON public.orders(buyer_id);
CREATE INDEX IF NOT EXISTS idx_orders_seller ON public.orders(seller_id);
CREATE INDEX IF NOT EXISTS idx_orders_product ON public.orders(product_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_paypal ON public.orders(paypal_order_id);
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='orders' AND policyname='orders_own') THEN
    CREATE POLICY "orders_own" ON public.orders FOR ALL USING (auth.uid() = buyer_id OR auth.uid() = seller_id);
  END IF;
END $$;

-- ─── Order Payment Polling ────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.order_payments (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  paypal_order_id text NOT NULL,
  status text NOT NULL DEFAULT 'created' CHECK (status IN ('created','pending','paid','failed','cancelled','refunded')),
  amount_cents integer NOT NULL,
  retry_count integer NOT NULL DEFAULT 0,
  last_attempted_at timestamptz,
  completed_at timestamptz,
  raw_response jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_order_payments_order ON public.order_payments(order_id);
CREATE INDEX IF NOT EXISTS idx_order_payments_status ON public.order_payments(status);
ALTER TABLE public.order_payments ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='order_payments' AND policyname='order_payments_own') THEN
    CREATE POLICY "order_payments_own" ON public.order_payments FOR ALL USING (
      EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (o.buyer_id = auth.uid() OR o.seller_id = auth.uid()))
    );
  END IF;
END $$;

-- ─── Appeals ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.appeals (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  suspension_reason text,
  appeal_text text NOT NULL CHECK (char_length(appeal_text) >= 20),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','ai_reviewed','approved','rejected')),
  ai_verdict text CHECK (ai_verdict IN ('approve','reject','escalate')),
  ai_reasoning text,
  admin_response text,
  reviewed_by uuid REFERENCES public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_appeals_user ON public.appeals(user_id);
CREATE INDEX IF NOT EXISTS idx_appeals_status ON public.appeals(status);
ALTER TABLE public.appeals ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='appeals' AND policyname='appeals_own_read') THEN
    CREATE POLICY "appeals_own_read" ON public.appeals FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='appeals' AND policyname='appeals_own_insert') THEN
    CREATE POLICY "appeals_own_insert" ON public.appeals FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='appeals' AND policyname='appeals_admin') THEN
    CREATE POLICY "appeals_admin" ON public.appeals FOR ALL USING (
      EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin IS TRUE)
    );
  END IF;
END $$;

-- ─── Admin Messages ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.admin_messages (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  admin_id uuid NOT NULL REFERENCES public.profiles(id),
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject text NOT NULL,
  body text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_admin_msg_recipient ON public.admin_messages(recipient_id);
ALTER TABLE public.admin_messages ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='admin_messages' AND policyname='admin_msg_read') THEN
    CREATE POLICY "admin_msg_read" ON public.admin_messages FOR SELECT USING (
      auth.uid() = recipient_id OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin IS TRUE)
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='admin_messages' AND policyname='admin_msg_insert') THEN
    CREATE POLICY "admin_msg_insert" ON public.admin_messages FOR INSERT WITH CHECK (
      EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin IS TRUE)
    );
  END IF;
END $$;

-- ─── Auto-expire boosts ──────────────────────────────────────
CREATE OR REPLACE FUNCTION public.expire_boosts()
RETURNS void AS $$
BEGIN
  UPDATE public.product_boosts SET status = 'expired' WHERE status = 'active' AND expires_at < now();
  UPDATE public.products SET is_boosted = false, boost_expires_at = NULL
    WHERE is_boosted = true AND (boost_expires_at IS NULL OR boost_expires_at < now())
    AND id NOT IN (SELECT product_id FROM public.product_boosts WHERE status = 'active' AND expires_at > now());
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ─── RPC: apply_boost_from_wallet ────────────────────────────
CREATE OR REPLACE FUNCTION public.apply_boost_from_wallet(
  p_product_id uuid,
  p_tier_slug text
)
RETURNS jsonb AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_tier record;
  v_product record;
  v_wallet record;
  v_tx_id uuid;
  v_boost_id uuid;
BEGIN
  SELECT * INTO v_tier FROM public.boost_tiers WHERE slug = p_tier_slug AND is_active = true;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'Tier not found'); END IF;

  SELECT * INTO v_product FROM public.products WHERE id = p_product_id AND seller_id = v_user_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'Product not found or not yours'); END IF;

  SELECT * INTO v_wallet FROM public.seller_wallets WHERE user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'Wallet not found'); END IF;
  IF v_wallet.balance_cents < v_tier.price_cents THEN RETURN jsonb_build_object('error', 'Insufficient wallet balance'); END IF;

  UPDATE public.seller_wallets SET balance_cents = balance_cents - v_tier.price_cents, updated_at = now() WHERE user_id = v_user_id;

  INSERT INTO public.wallet_transactions (user_id, type, amount_cents, status, description)
    VALUES (v_user_id, 'boost', -v_tier.price_cents, 'completed', 'Boost: ' || v_tier.name)
    RETURNING id INTO v_tx_id;

  INSERT INTO public.product_boosts (product_id, seller_id, tier_id, wallet_tx_id, expires_at)
    VALUES (p_product_id, v_user_id, v_tier.id, v_tx_id, now() + (v_tier.duration_hours || ' hours')::interval)
    RETURNING id INTO v_boost_id;

  UPDATE public.products SET is_boosted = true, boost_expires_at = now() + (v_tier.duration_hours || ' hours')::interval WHERE id = p_product_id;

  RETURN jsonb_build_object('success', true, 'boost_id', v_boost_id, 'expires_at', now() + (v_tier.duration_hours || ' hours')::interval);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ─── RPC: process_seller_withdrawal ──────────────────────────
CREATE OR REPLACE FUNCTION public.process_seller_withdrawal(
  p_amount_cents integer,
  p_paypal_payout_id text DEFAULT NULL
)
RETURNS jsonb AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_wallet record;
  v_fee_cents integer;
  v_net_cents integer;
  v_tx_id uuid;
BEGIN
  IF p_amount_cents <= 0 THEN RETURN jsonb_build_object('error', 'Invalid amount'); END IF;
  v_fee_cents := ROUND(p_amount_cents * 0.1);
  v_net_cents := p_amount_cents - v_fee_cents;

  SELECT * INTO v_wallet FROM public.seller_wallets WHERE user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'Wallet not found'); END IF;
  IF v_wallet.balance_cents < p_amount_cents THEN RETURN jsonb_build_object('error', 'Insufficient balance'); END IF;

  UPDATE public.seller_wallets SET
    balance_cents = balance_cents - p_amount_cents,
    total_withdrawn_cents = total_withdrawn_cents + v_net_cents,
    updated_at = now()
  WHERE user_id = v_user_id;

  INSERT INTO public.wallet_transactions (user_id, type, amount_cents, paypal_payout_id, status, description)
    VALUES (v_user_id, 'withdrawal', -p_amount_cents, p_paypal_payout_id, 'pending', 'Withdrawal (10% fee deducted)')
    RETURNING id INTO v_tx_id;

  INSERT INTO public.wallet_transactions (user_id, type, amount_cents, status, description)
    VALUES (v_user_id, 'fee', -v_fee_cents, 'completed', 'Platform fee (10%)');

  RETURN jsonb_build_object('success', true, 'withdrawn_cents', v_net_cents, 'fee_cents', v_fee_cents, 'tx_id', v_tx_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ─── RPC: credit_seller_on_order ─────────────────────────────
CREATE OR REPLACE FUNCTION public.credit_seller_on_order(
  p_order_id uuid
)
RETURNS jsonb AS $$
DECLARE
  v_order record;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id AND status = 'paid';
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'Order not found or not paid'); END IF;

  INSERT INTO public.seller_wallets (user_id, balance_cents, total_earned_cents)
    VALUES (v_order.seller_id, v_order.seller_payout_cents, v_order.seller_payout_cents)
    ON CONFLICT (user_id) DO UPDATE SET
      balance_cents = seller_wallets.balance_cents + v_order.seller_payout_cents,
      total_earned_cents = seller_wallets.total_earned_cents + v_order.seller_payout_cents,
      updated_at = now();

  INSERT INTO public.wallet_transactions (user_id, type, amount_cents, reference, status, description)
    VALUES (v_order.seller_id, 'order_credit', v_order.seller_payout_cents, v_order.id::text, 'completed', 'Order payment received');

  RETURN jsonb_build_object('success', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
