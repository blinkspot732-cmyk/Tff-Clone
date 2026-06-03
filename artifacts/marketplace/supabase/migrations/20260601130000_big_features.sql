-- ============================================================
-- BIG FEATURES MIGRATION
-- Auto-profile trigger, storage buckets, device tracking,
-- privacy settings, more categories, login attempts
-- ============================================================

-- ============================================================
-- 1. Auto-create profile on user signup
-- ============================================================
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
    regexp_replace(split_part(NEW.email, '@', 1), '[^a-z0-9_]', '_', 'g')
  );
  -- Ensure handle is lowercase
  v_handle := lower(v_handle);
  -- Ensure handle is unique by appending random suffix if needed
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

  INSERT INTO public.profiles (id, handle, display_name, email, referral_code)
  VALUES (NEW.id, v_handle, v_display_name, NEW.email, v_referral)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- 2. Storage buckets
-- ============================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('avatars', 'avatars', true, 5242880, ARRAY['image/jpeg','image/jpg','image/png','image/webp','image/gif']),
  ('product-images', 'product-images', true, 10485760, ARRAY['image/jpeg','image/jpg','image/png','image/webp']),
  ('kyc-documents', 'kyc-documents', false, 10485760, ARRAY['image/jpeg','image/jpg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit;

-- ============================================================
-- 3. Storage RLS policies
-- ============================================================

-- Avatars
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
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='avatars_own_delete') THEN
    CREATE POLICY "avatars_own_delete" ON storage.objects FOR DELETE USING (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);
  END IF;
END $$;

-- Product images
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='product_images_public_select') THEN
    CREATE POLICY "product_images_public_select" ON storage.objects FOR SELECT USING (bucket_id = 'product-images');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='product_images_auth_insert') THEN
    CREATE POLICY "product_images_auth_insert" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'product-images' AND auth.role() = 'authenticated');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='product_images_own_delete') THEN
    CREATE POLICY "product_images_own_delete" ON storage.objects FOR DELETE USING (bucket_id = 'product-images' AND auth.uid()::text = (storage.foldername(name))[1]);
  END IF;
END $$;

-- KYC documents (private)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='kyc_own_select') THEN
    CREATE POLICY "kyc_own_select" ON storage.objects FOR SELECT USING (bucket_id = 'kyc-documents' AND auth.uid()::text = (storage.foldername(name))[1]);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='kyc_auth_insert') THEN
    CREATE POLICY "kyc_auth_insert" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'kyc-documents' AND auth.role() = 'authenticated');
  END IF;
END $$;

-- ============================================================
-- 4. Device registrations (2 accounts per device limit)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.device_registrations (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  fingerprint text NOT NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ip_address text,
  user_agent text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT device_registrations_unique UNIQUE (fingerprint, user_id)
);
CREATE INDEX IF NOT EXISTS idx_device_reg_fingerprint ON public.device_registrations(fingerprint);
CREATE INDEX IF NOT EXISTS idx_device_reg_user ON public.device_registrations(user_id);
ALTER TABLE public.device_registrations ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='device_registrations' AND policyname='Users manage own devices') THEN
    CREATE POLICY "Users manage own devices" ON public.device_registrations FOR ALL USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='device_registrations' AND policyname='Service can read devices') THEN
    CREATE POLICY "Service can read devices" ON public.device_registrations FOR SELECT USING (true);
  END IF;
END $$;

-- ============================================================
-- 5. Privacy settings + additional profile columns
-- ============================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS privacy_profile text NOT NULL DEFAULT 'everyone'
    CHECK (privacy_profile IN ('everyone','followers','nobody')),
  ADD COLUMN IF NOT EXISTS privacy_phone text NOT NULL DEFAULT 'nobody'
    CHECK (privacy_phone IN ('everyone','followers','nobody')),
  ADD COLUMN IF NOT EXISTS privacy_location text NOT NULL DEFAULT 'everyone'
    CHECK (privacy_location IN ('everyone','followers','nobody')),
  ADD COLUMN IF NOT EXISTS privacy_online text NOT NULL DEFAULT 'followers'
    CHECK (privacy_online IN ('everyone','followers','nobody')),
  ADD COLUMN IF NOT EXISTS country text,
  ADD COLUMN IF NOT EXISTS website text,
  ADD COLUMN IF NOT EXISTS total_sold integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS response_rate integer NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS trust_score integer NOT NULL DEFAULT 50;

-- ============================================================
-- 6. KYC document columns on seller_verification
-- ============================================================
ALTER TABLE public.seller_verification
  ADD COLUMN IF NOT EXISTS id_type text DEFAULT 'national_id'
    CHECK (id_type IN ('national_id','passport','driving_license','voter_id')),
  ADD COLUMN IF NOT EXISTS id_back_url text,
  ADD COLUMN IF NOT EXISTS kyc_selfie_url text,
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS date_of_birth date,
  ADD COLUMN IF NOT EXISTS address text;

-- ============================================================
-- 7. Expanded categories
-- ============================================================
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

-- ============================================================
-- 8. RPC to count accounts on device (for limit check)
-- ============================================================
CREATE OR REPLACE FUNCTION public.count_accounts_on_device(p_fingerprint text)
RETURNS integer AS $$
  SELECT COUNT(DISTINCT user_id)::integer
  FROM public.device_registrations
  WHERE fingerprint = p_fingerprint;
$$ LANGUAGE sql SECURITY DEFINER;
