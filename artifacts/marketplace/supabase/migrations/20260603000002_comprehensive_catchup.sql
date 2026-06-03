-- ============================================================
-- COMPREHENSIVE CATCH-UP MIGRATION
-- Bridges the old remote schema to the new app schema
-- ============================================================

-- ─── 1. FIX PROFILES ────────────────────────────────────────

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS handle text,
  ADD COLUMN IF NOT EXISTS display_name text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS suspension_reason text,
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_online boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS last_seen timestamptz,
  ADD COLUMN IF NOT EXISTS rating numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS review_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS follower_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS following_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS product_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sold_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS wallet_balance_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dark_mode boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS location text,
  ADD COLUMN IF NOT EXISTS total_sold integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS response_rate integer NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS trust_score integer NOT NULL DEFAULT 50;

-- Populate handle from username, display_name from full_name
UPDATE public.profiles SET handle = username WHERE handle IS NULL AND username IS NOT NULL;
UPDATE public.profiles SET handle = split_part(COALESCE(email,''), '@', 1) WHERE handle IS NULL OR handle = '';
UPDATE public.profiles SET display_name = full_name WHERE display_name IS NULL AND full_name IS NOT NULL;
UPDATE public.profiles SET status = 'active' WHERE status IS NULL;

-- Add unique constraint on handle if not exists
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_handle_unique') THEN
    UPDATE public.profiles SET handle = id::text WHERE handle IS NULL OR handle = '';
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_handle_unique UNIQUE (handle);
  END IF;
END $$;

-- RLS on profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='profiles' AND policyname='profiles_public_read') THEN
    CREATE POLICY "profiles_public_read" ON public.profiles FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='profiles' AND policyname='profiles_own_write') THEN
    CREATE POLICY "profiles_own_write" ON public.profiles FOR ALL USING (auth.uid() = id);
  END IF;
END $$;

-- ─── 2. CATEGORIES ──────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.categories (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  icon text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='categories' AND policyname='categories_read') THEN
    CREATE POLICY "categories_read" ON public.categories FOR SELECT USING (true);
  END IF;
END $$;

INSERT INTO public.categories (slug, name, icon, sort_order) VALUES
  ('womens-fashion', 'Women''s Fashion', 'Shirt', 1),
  ('mens-fashion', 'Men''s Fashion', 'Shirt', 2),
  ('kids-baby', 'Kids & Baby', 'Baby', 3),
  ('home-living', 'Home & Living', 'Home', 4),
  ('beauty-care', 'Beauty & Care', 'Sparkles', 5),
  ('electronics', 'Electronics', 'Monitor', 6),
  ('sports-fitness', 'Sports & Fitness', 'Dumbbell', 7),
  ('books-stationery', 'Books & Stationery', 'BookOpen', 8),
  ('toys-games', 'Toys & Games', 'Gift', 9),
  ('vehicles', 'Vehicles', 'Car', 10),
  ('art-collectibles', 'Art & Collectibles', 'Palette', 11),
  ('health-wellness', 'Health & Wellness', 'HeartPulse', 12),
  ('watches-jewellery', 'Watches & Jewellery', 'Watch', 13),
  ('bags-luggage', 'Bags & Luggage', 'Briefcase', 14),
  ('footwear', 'Footwear', 'Footprints', 15),
  ('pets', 'Pets', 'PawPrint', 16),
  ('garden-outdoor', 'Garden & Outdoor', 'Leaf', 17),
  ('musical', 'Musical Instruments', 'Music', 18),
  ('food-grocery', 'Food & Grocery', 'ShoppingBasket', 19),
  ('tools-hardware', 'Tools & Hardware', 'Wrench', 20),
  ('other', 'Other', 'Package', 99)
ON CONFLICT (slug) DO NOTHING;

-- ─── 3. FIX PRODUCTS ────────────────────────────────────────

-- Add missing columns (price_cents is critical)
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS price_cents integer,
  ADD COLUMN IF NOT EXISTS original_price_cents integer,
  ADD COLUMN IF NOT EXISTS category_id uuid REFERENCES public.categories(id),
  ADD COLUMN IF NOT EXISTS condition text DEFAULT 'good',
  ADD COLUMN IF NOT EXISTS stock integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_boosted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS boost_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_negotiable boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_new boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS delivery_options text[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS return_policy text,
  ADD COLUMN IF NOT EXISTS attributes jsonb,
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS lat numeric,
  ADD COLUMN IF NOT EXISTS lon numeric,
  ADD COLUMN IF NOT EXISTS views_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS likes_count integer NOT NULL DEFAULT 0;

-- Fix status column - products table has status but may use different values
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_status_check' AND conrelid = 'public.products'::regclass) THEN
    -- Add check if not exists (silently skip if constraint can't be added due to bad data)
    BEGIN
      ALTER TABLE public.products ADD CONSTRAINT products_status_check
        CHECK (status IN ('active','sold','archived','draft','pending'));
    EXCEPTION WHEN others THEN NULL;
    END;
  END IF;
END $$;

-- Populate price_cents from existing price column (price is numeric in old schema)
UPDATE public.products SET price_cents = ROUND(price * 100)::integer WHERE price_cents IS NULL AND price IS NOT NULL;
UPDATE public.products SET price_cents = 0 WHERE price_cents IS NULL;

-- RLS on products
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='products' AND policyname='products_public_read') THEN
    CREATE POLICY "products_public_read" ON public.products FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='products' AND policyname='products_seller_write') THEN
    CREATE POLICY "products_seller_write" ON public.products FOR ALL USING (auth.uid() = seller_id);
  END IF;
END $$;

-- ─── 4. PRODUCT IMAGES ──────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.product_images (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  url text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_product_images_product ON public.product_images(product_id);
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='product_images' AND policyname='product_images_read') THEN
    CREATE POLICY "product_images_read" ON public.product_images FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='product_images' AND policyname='product_images_seller_write') THEN
    CREATE POLICY "product_images_seller_write" ON public.product_images FOR ALL USING (
      EXISTS (SELECT 1 FROM public.products WHERE id = product_id AND seller_id = auth.uid())
    );
  END IF;
END $$;

-- ─── 5. CHATS ────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.chats (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  last_message text,
  last_message_at timestamptz,
  buyer_unread integer NOT NULL DEFAULT 0,
  seller_unread integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chats_unique UNIQUE (buyer_id, seller_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_chats_buyer ON public.chats(buyer_id);
CREATE INDEX IF NOT EXISTS idx_chats_seller ON public.chats(seller_id);
ALTER TABLE public.chats ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='chats' AND policyname='chats_parties') THEN
    CREATE POLICY "chats_parties" ON public.chats FOR ALL USING (auth.uid() = buyer_id OR auth.uid() = seller_id);
  END IF;
END $$;

-- ─── 6. REBUILD MESSAGES TABLE ──────────────────────────────
-- Old messages table has wrong schema; rename to legacy and create fresh

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='messages' AND column_name='chat_id') THEN
    -- Already has new schema, skip
    NULL;
  ELSE
    -- Rename old table
    ALTER TABLE public.messages RENAME TO messages_legacy;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  chat_id uuid NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'text' CHECK (kind IN ('text','image','location','offer')),
  body text,
  image_url text,
  latitude numeric,
  longitude numeric,
  offer_cents integer,
  offer_status text DEFAULT 'pending' CHECK (offer_status IN ('pending','accepted','declined')),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_messages_chat ON public.messages(chat_id);
CREATE INDEX IF NOT EXISTS idx_messages_sender ON public.messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_created ON public.messages(chat_id, created_at);
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='messages' AND policyname='messages_chat_parties') THEN
    CREATE POLICY "messages_chat_parties" ON public.messages FOR ALL USING (
      EXISTS (SELECT 1 FROM public.chats WHERE id = chat_id AND (buyer_id = auth.uid() OR seller_id = auth.uid()))
    );
  END IF;
END $$;
-- Enable realtime on messages
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.chats;

-- ─── 7. ORDERS ──────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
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

-- ─── 8. ORDER PAYMENTS ──────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.order_payments (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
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

-- ─── 9. APPEALS ─────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.appeals (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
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
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='appeals' AND policyname='appeals_own') THEN
    CREATE POLICY "appeals_own" ON public.appeals FOR ALL USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='appeals' AND policyname='appeals_admin_read') THEN
    CREATE POLICY "appeals_admin_read" ON public.appeals FOR SELECT USING (
      EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='appeals' AND policyname='appeals_admin_write') THEN
    CREATE POLICY "appeals_admin_write" ON public.appeals FOR UPDATE USING (
      EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
    );
  END IF;
END $$;

-- ─── 10. NOTIFICATIONS ──────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  link text,
  read_at timestamptz,
  data jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON public.notifications(user_id, created_at);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='notifications' AND policyname='notifications_own') THEN
    CREATE POLICY "notifications_own" ON public.notifications FOR ALL USING (auth.uid() = user_id);
  END IF;
END $$;

-- ─── 11. FAVORITES ──────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.favorites (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT favorites_unique UNIQUE (user_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_favorites_user ON public.favorites(user_id);
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='favorites' AND policyname='favorites_own') THEN
    CREATE POLICY "favorites_own" ON public.favorites FOR ALL USING (auth.uid() = user_id);
  END IF;
END $$;

-- ─── 12. BLOCKED USERS ──────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.blocked_users (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  blocker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT blocked_users_unique UNIQUE (blocker_id, blocked_id)
);
ALTER TABLE public.blocked_users ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='blocked_users' AND policyname='blocked_users_own') THEN
    CREATE POLICY "blocked_users_own" ON public.blocked_users FOR ALL USING (auth.uid() = blocker_id);
  END IF;
END $$;

-- ─── 13. REPORTS ────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.reports (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reported_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  reason text NOT NULL,
  details text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','reviewed','resolved','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='reports' AND policyname='reports_reporter') THEN
    CREATE POLICY "reports_reporter" ON public.reports FOR INSERT WITH CHECK (auth.uid() = reporter_id);
  END IF;
END $$;

-- ─── 14. DEVICE REGISTRATIONS ───────────────────────────────

CREATE TABLE IF NOT EXISTS public.device_registrations (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  fingerprint text NOT NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ip_address text,
  user_agent text,
  created_at timestamptz DEFAULT now(),
  CONSTRAINT device_registrations_unique UNIQUE (fingerprint, user_id)
);
ALTER TABLE public.device_registrations ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='device_registrations' AND policyname='dr_own') THEN
    CREATE POLICY "dr_own" ON public.device_registrations FOR ALL USING (auth.uid() = user_id);
  END IF;
END $$;

-- ─── 15. STORAGE BUCKETS ────────────────────────────────────

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('avatars', 'avatars', true, 5242880, ARRAY['image/jpeg','image/jpg','image/png','image/webp','image/gif']),
  ('product-images', 'product-images', true, 10485760, ARRAY['image/jpeg','image/jpg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public, file_size_limit = EXCLUDED.file_size_limit;

-- Storage policies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='avatars_public_select') THEN
    CREATE POLICY "avatars_public_select" ON storage.objects FOR SELECT USING (bucket_id = 'avatars');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='avatars_auth_insert') THEN
    CREATE POLICY "avatars_auth_insert" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'avatars' AND auth.role() = 'authenticated');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='avatars_own_update') THEN
    CREATE POLICY "avatars_own_update" ON storage.objects FOR UPDATE USING (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='product_images_public_select') THEN
    CREATE POLICY "product_images_public_select" ON storage.objects FOR SELECT USING (bucket_id = 'product-images');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='product_images_auth_insert') THEN
    CREATE POLICY "product_images_auth_insert" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'product-images' AND auth.role() = 'authenticated');
  END IF;
END $$;

-- ─── 16. AUTO-PROFILE TRIGGER ───────────────────────────────

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_handle text;
  v_display_name text;
  v_referral text;
BEGIN
  v_handle := COALESCE(
    NEW.raw_user_meta_data->>'handle',
    NEW.raw_user_meta_data->>'username',
    regexp_replace(lower(split_part(NEW.email, '@', 1)), '[^a-z0-9_]', '_', 'g')
  );
  IF v_handle = '' OR v_handle IS NULL THEN v_handle := 'user'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE handle = v_handle) THEN
    v_handle := v_handle || floor(random() * 9000 + 1000)::text;
  END IF;
  v_display_name := COALESCE(
    NEW.raw_user_meta_data->>'display_name',
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    v_handle
  );
  v_referral := upper(substring(v_handle, 1, 4)) || floor(random() * 9000 + 1000)::text;

  INSERT INTO public.profiles (id, handle, display_name, email, referral_code, status)
  VALUES (NEW.id, v_handle, v_display_name, NEW.email, v_referral, 'active')
  ON CONFLICT (id) DO UPDATE SET
    handle = COALESCE(EXCLUDED.handle, profiles.handle),
    display_name = COALESCE(EXCLUDED.display_name, profiles.display_name),
    email = COALESCE(EXCLUDED.email, profiles.email);

  INSERT INTO public.seller_wallets (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ─── 17. COUNT DEVICES RPC ──────────────────────────────────

CREATE OR REPLACE FUNCTION public.count_accounts_on_device(p_fingerprint text)
RETURNS integer AS $$
  SELECT COUNT(DISTINCT user_id)::integer
  FROM public.device_registrations
  WHERE fingerprint = p_fingerprint;
$$ LANGUAGE sql SECURITY DEFINER;

-- ─── 18. SELLER CREDIT TRIGGER ──────────────────────────────
-- Re-add this trigger now that orders table exists

CREATE OR REPLACE FUNCTION credit_seller_on_order_paid()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NEW.status = 'paid' AND (OLD.status IS NULL OR OLD.status != 'paid') THEN
    INSERT INTO seller_wallets (user_id, balance_cents, total_earned_cents)
    VALUES (NEW.seller_id, NEW.seller_payout_cents, NEW.seller_payout_cents)
    ON CONFLICT (user_id) DO UPDATE SET
      balance_cents = seller_wallets.balance_cents + NEW.seller_payout_cents,
      total_earned_cents = seller_wallets.total_earned_cents + NEW.seller_payout_cents,
      updated_at = NOW();
    INSERT INTO wallet_transactions (user_id, type, amount_cents, status, description)
    VALUES (NEW.seller_id, 'order_credit', NEW.seller_payout_cents, 'completed', 'Sale payment (90% after platform fee)');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_order_paid_credit_seller ON public.orders;
CREATE TRIGGER on_order_paid_credit_seller
  AFTER UPDATE ON public.orders
  FOR EACH ROW
  WHEN (NEW.status = 'paid' AND (OLD.status IS DISTINCT FROM 'paid'))
  EXECUTE FUNCTION credit_seller_on_order_paid();

-- ─── 19. FOLLOWS FIX ────────────────────────────────────────

ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='follows' AND policyname='follows_own') THEN
    CREATE POLICY "follows_own" ON public.follows FOR ALL USING (auth.uid() = follower_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='follows' AND policyname='follows_read') THEN
    CREATE POLICY "follows_read" ON public.follows FOR SELECT USING (true);
  END IF;
END $$;

-- Add missing columns to follows
ALTER TABLE public.follows
  ADD COLUMN IF NOT EXISTS follower_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS following_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE;

-- ─── 20. REVIEWS FIX ────────────────────────────────────────

ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS body text,
  ADD COLUMN IF NOT EXISTS product_id uuid REFERENCES public.products(id),
  ADD COLUMN IF NOT EXISTS seller_reply text,
  ADD COLUMN IF NOT EXISTS likes integer NOT NULL DEFAULT 0;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='reviews' AND policyname='reviews_read') THEN
    CREATE POLICY "reviews_read" ON public.reviews FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='reviews' AND policyname='reviews_buyer_write') THEN
    CREATE POLICY "reviews_buyer_write" ON public.reviews FOR ALL USING (auth.uid() = buyer_id);
  END IF;
END $$;

-- ─── 21. REALTIME ───────────────────────────────────────────

DO $$ BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications; EXCEPTION WHEN others THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.orders; EXCEPTION WHEN others THEN NULL; END;
END $$;
