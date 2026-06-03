-- ─────────────────────────────────────────────────────────────────────────────
-- boost_tiers: many tiers for Paystack-funded boosts
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS boost_tiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  duration_hours INTEGER NOT NULL,
  priority INTEGER NOT NULL DEFAULT 0,
  badge_label TEXT NOT NULL DEFAULT 'Boosted',
  features TEXT[] NOT NULL DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed many boost tiers (upsert to avoid duplicates)
INSERT INTO boost_tiers (name, slug, description, price_cents, duration_hours, priority, badge_label, features) VALUES
  ('Starter Boost',  'starter',   'Give your listing a quick push to the top',        9900,   24,  1,  'Boosted',   ARRAY['Top of category feed for 24h', 'Highlighted listing card', 'Priority in search']),
  ('Bronze Boost',   'bronze',    'More eyes on your listing for 2 days',             19900,  48,  2,  'Bronze',    ARRAY['Top of category feed for 48h', 'Bronze badge on listing', 'Priority in search', 'Featured in Browse']),
  ('Silver Boost',   'silver',    'Great visibility for the weekend',                 34900,  72,  3,  'Silver',    ARRAY['Top of category for 72h', 'Silver badge', 'Priority search', 'Homepage spot', 'Featured in emails']),
  ('Gold Boost',     'gold',      '5-day premium placement',                          49900,  120, 4,  'Gold',      ARRAY['5-day top placement', 'Gold badge', 'Homepage carousel', 'Priority search', 'Promoted in notifications']),
  ('Platinum Boost', 'platinum',  'One full week of maximum visibility',              79900,  168, 5,  'Platinum',  ARRAY['7-day top placement', 'Platinum badge', 'Top of all feeds', 'Push notification blast', 'Homepage banner']),
  ('Diamond Boost',  'diamond',   '10 days — go diamond or go home',                 99900,  240, 6,  'Diamond',   ARRAY['10-day premium placement', 'Diamond badge', 'Pinned to category top', 'Push notifications', 'Social sharing']),
  ('Elite Boost',    'elite',     'Two weeks of elite exposure',                      149900, 336, 7,  'Elite',     ARRAY['14-day elite placement', 'Elite badge & border', 'Daily homepage feature', 'Push blast', 'Email to buyers']),
  ('Premium Boost',  'premium',   '3 weeks — the serious seller upgrade',             199900, 504, 8,  'Premium',   ARRAY['21-day premium run', 'Premium badge', 'Featured collections', 'Weekly email blast', 'Social post']),
  ('Mega Boost',     'mega',      'Full month — maximum reach guaranteed',            299900, 720, 9,  'Mega',      ARRAY['30-day max placement', 'Mega badge', 'All feed positions', 'Weekly blast', 'Social coverage', 'Seller spotlight']),
  ('Ultimate Boost', 'ultimate',  '2 months — the ultimate seller power-up',         499900, 1440,10, 'Ultimate',  ARRAY['60-day ultimate run', 'Ultimate badge', 'Permanent top position', 'Daily notifications', 'Full marketing suite', 'Dedicated seller page'])
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  price_cents = EXCLUDED.price_cents,
  duration_hours = EXCLUDED.duration_hours,
  priority = EXCLUDED.priority,
  badge_label = EXCLUDED.badge_label,
  features = EXCLUDED.features,
  is_active = EXCLUDED.is_active;

-- ─────────────────────────────────────────────────────────────────────────────
-- seller_wallets
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS seller_wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  balance_cents INTEGER NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  paypal_email TEXT,
  total_earned_cents INTEGER NOT NULL DEFAULT 0,
  total_withdrawn_cents INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE seller_wallets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Wallets: owners only" ON seller_wallets;
CREATE POLICY "Wallets: owners only" ON seller_wallets
  FOR ALL USING (auth.uid() = user_id);

-- Auto-create wallet on profile creation
CREATE OR REPLACE FUNCTION create_wallet_for_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO seller_wallets (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_wallet ON profiles;
CREATE TRIGGER on_auth_user_created_wallet
  AFTER INSERT ON profiles
  FOR EACH ROW EXECUTE FUNCTION create_wallet_for_new_user();

-- Back-fill wallets for existing users
INSERT INTO seller_wallets (user_id)
SELECT id FROM profiles WHERE id NOT IN (SELECT user_id FROM seller_wallets)
ON CONFLICT DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────────
-- wallet_transactions
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('topup','withdrawal','boost','order_credit','fee','refund')),
  amount_cents INTEGER NOT NULL,
  reference TEXT,
  paystack_reference TEXT,
  paypal_payout_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','failed')),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE wallet_transactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Wallet txs: owner only" ON wallet_transactions;
CREATE POLICY "Wallet txs: owner only" ON wallet_transactions
  FOR ALL USING (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- order_payments
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS order_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  paypal_order_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created','pending','paid','failed','cancelled','refunded')),
  amount_cents INTEGER NOT NULL,
  retry_count INTEGER NOT NULL DEFAULT 0,
  last_attempted_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE order_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Payments: order parties only" ON order_payments;
CREATE POLICY "Payments: order parties only" ON order_payments
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM orders
      WHERE orders.id = order_payments.order_id
        AND (orders.buyer_id = auth.uid() OR orders.seller_id = auth.uid())
    )
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- admin_messages
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS admin_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE admin_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin messages: owner read" ON admin_messages;
CREATE POLICY "Admin messages: owner read" ON admin_messages
  FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Admin messages: admin insert" ON admin_messages;
CREATE POLICY "Admin messages: admin insert" ON admin_messages
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true)
  );
DROP POLICY IF EXISTS "Admin messages: owner update" ON admin_messages;
CREATE POLICY "Admin messages: owner update" ON admin_messages
  FOR UPDATE USING (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- reviewed_by column on appeals (if missing)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE appeals ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES auth.users(id);

-- ─────────────────────────────────────────────────────────────────────────────
-- apply_boost_from_wallet RPC
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION apply_boost_from_wallet(p_product_id UUID, p_tier_slug TEXT)
RETURNS JSON LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_tier boost_tiers%ROWTYPE;
  v_wallet seller_wallets%ROWTYPE;
  v_tx_id UUID;
  v_expires_at TIMESTAMPTZ;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  SELECT * INTO v_tier FROM boost_tiers WHERE slug = p_tier_slug AND is_active = true;
  IF v_tier.id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Boost tier not found');
  END IF;

  SELECT * INTO v_wallet FROM seller_wallets WHERE user_id = v_user_id FOR UPDATE;
  IF v_wallet.id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Wallet not found');
  END IF;

  IF v_wallet.balance_cents < v_tier.price_cents THEN
    RETURN json_build_object('success', false, 'error', 'Insufficient wallet balance. Top up via Paystack first.');
  END IF;

  UPDATE seller_wallets SET balance_cents = balance_cents - v_tier.price_cents, updated_at = NOW()
  WHERE user_id = v_user_id;

  v_expires_at := NOW() + (v_tier.duration_hours || ' hours')::INTERVAL;

  UPDATE products SET
    is_boosted = true,
    boost_expires_at = v_expires_at,
    updated_at = NOW()
  WHERE id = p_product_id AND seller_id = v_user_id;

  IF NOT FOUND THEN
    UPDATE seller_wallets SET balance_cents = balance_cents + v_tier.price_cents, updated_at = NOW()
    WHERE user_id = v_user_id;
    RETURN json_build_object('success', false, 'error', 'Product not found or you do not own it');
  END IF;

  INSERT INTO wallet_transactions (user_id, type, amount_cents, status, description)
  VALUES (v_user_id, 'boost', -v_tier.price_cents, 'completed',
    'Boost: ' || v_tier.name || ' (' || v_tier.duration_hours || 'h)')
  RETURNING id INTO v_tx_id;

  RETURN json_build_object(
    'success', true,
    'expires_at', v_expires_at::TEXT,
    'tx_id', v_tx_id,
    'tier', v_tier.name
  );
END;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- process_seller_withdrawal RPC
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION process_seller_withdrawal(p_amount_cents INTEGER, p_paypal_payout_id TEXT DEFAULT NULL)
RETURNS JSON LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_wallet seller_wallets%ROWTYPE;
  v_fee_cents INTEGER;
  v_net_cents INTEGER;
  v_tx_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN json_build_object('error', 'Not authenticated');
  END IF;

  v_fee_cents := ROUND(p_amount_cents * 0.1);
  v_net_cents := p_amount_cents - v_fee_cents;

  SELECT * INTO v_wallet FROM seller_wallets WHERE user_id = v_user_id FOR UPDATE;
  IF v_wallet.id IS NULL THEN
    RETURN json_build_object('error', 'Wallet not found');
  END IF;
  IF v_wallet.balance_cents < p_amount_cents THEN
    RETURN json_build_object('error', 'Insufficient balance');
  END IF;

  UPDATE seller_wallets SET
    balance_cents = balance_cents - p_amount_cents,
    total_withdrawn_cents = total_withdrawn_cents + p_amount_cents,
    updated_at = NOW()
  WHERE user_id = v_user_id;

  INSERT INTO wallet_transactions (user_id, type, amount_cents, status, description, paypal_payout_id)
  VALUES (v_user_id, 'withdrawal', -p_amount_cents, 'pending',
    'Withdrawal — 10% fee deducted ($' || (v_fee_cents::FLOAT/100)::TEXT || ')',
    p_paypal_payout_id)
  RETURNING id INTO v_tx_id;

  INSERT INTO wallet_transactions (user_id, type, amount_cents, status, description)
  VALUES (v_user_id, 'fee', -v_fee_cents, 'completed', 'Platform fee 10%');

  RETURN json_build_object('success', true, 'tx_id', v_tx_id, 'net_cents', v_net_cents, 'fee_cents', v_fee_cents);
END;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- credit_seller_wallet: called when order is marked paid
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION credit_seller_on_order_paid()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NEW.status = 'paid' AND OLD.status != 'paid' THEN
    INSERT INTO seller_wallets (user_id, balance_cents, total_earned_cents)
    VALUES (NEW.seller_id, NEW.seller_payout_cents, NEW.seller_payout_cents)
    ON CONFLICT (user_id) DO UPDATE SET
      balance_cents = seller_wallets.balance_cents + NEW.seller_payout_cents,
      total_earned_cents = seller_wallets.total_earned_cents + NEW.seller_payout_cents,
      updated_at = NOW();

    INSERT INTO wallet_transactions (user_id, type, amount_cents, status, description)
    VALUES (NEW.seller_id, 'order_credit', NEW.seller_payout_cents, 'completed',
      'Sale payment (90% after 10% platform fee)');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_order_paid_credit_seller ON orders;
CREATE TRIGGER on_order_paid_credit_seller
  AFTER UPDATE ON orders
  FOR EACH ROW
  WHEN (NEW.status = 'paid' AND OLD.status IS DISTINCT FROM 'paid')
  EXECUTE FUNCTION credit_seller_on_order_paid();
