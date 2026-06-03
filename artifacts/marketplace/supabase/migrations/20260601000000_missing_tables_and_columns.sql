-- ============================================================
-- Missing tables and columns for the marketplace app
-- ============================================================

-- ─── Create core tables if they don't exist ──────────────────

-- profiles (base table)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  handle text UNIQUE,
  display_name text,
  email text,
  avatar_url text,
  bio text,
  location text,
  website text,
  phone text,
  rating numeric DEFAULT 0,
  review_count integer DEFAULT 0,
  follower_count integer DEFAULT 0,
  following_count integer DEFAULT 0,
  followers_count integer DEFAULT 0,
  product_count integer DEFAULT 0,
  sold_count integer DEFAULT 0,
  is_verified boolean NOT NULL DEFAULT false,
  is_suspended boolean NOT NULL DEFAULT false,
  suspension_reason text,
  suspended_at timestamptz,
  wallet_balance_cents integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_pkey PRIMARY KEY (id)
);

-- categories
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  icon text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT categories_pkey PRIMARY KEY (id)
);

-- products
CREATE TABLE IF NOT EXISTS public.products (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.categories(id),
  title text NOT NULL,
  description text,
  price numeric NOT NULL,
  discount_price numeric,
  images text[] NOT NULL DEFAULT '{}',
  condition text,
  location text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','sold','deleted','pending')),
  favorite_count integer NOT NULL DEFAULT 0,
  view_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT products_pkey PRIMARY KEY (id)
);

-- chats
CREATE TABLE IF NOT EXISTS public.chats (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz,
  CONSTRAINT chats_pkey PRIMARY KEY (id),
  CONSTRAINT chats_unique UNIQUE (buyer_id, seller_id, product_id)
);

-- messages
CREATE TABLE IF NOT EXISTS public.messages (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'text' CHECK (kind IN ('text','image','location','offer')),
  body text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT messages_pkey PRIMARY KEY (id)
);

-- reviews (create if not exists)
CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  order_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reviews_pkey PRIMARY KEY (id)
);

-- follows
CREATE TABLE IF NOT EXISTS public.follows (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  follower_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT follows_pkey PRIMARY KEY (id),
  CONSTRAINT follows_unique UNIQUE (follower_id, following_id)
);

-- favorites
CREATE TABLE IF NOT EXISTS public.favorites (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT favorites_pkey PRIMARY KEY (id),
  CONSTRAINT favorites_unique UNIQUE (user_id, product_id)
);

-- ─── Add missing columns safely ──────────────────────────────

-- Make reviews.order_id nullable (may already be)
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema='public' AND table_name='reviews' AND column_name='order_id'
               AND is_nullable='NO') THEN
    ALTER TABLE public.reviews ALTER COLUMN order_id DROP NOT NULL;
  END IF;
END $$;

-- Add missing columns to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_online boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS last_seen timestamp with time zone,
  ADD COLUMN IF NOT EXISTS dark_mode boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS referral_code text,
  ADD COLUMN IF NOT EXISTS invited_by uuid REFERENCES public.profiles(id);

-- Add missing columns to products
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS is_negotiable boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_boosted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS boost_expires_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS tags text[],
  ADD COLUMN IF NOT EXISTS stock integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS delivery_options text[],
  ADD COLUMN IF NOT EXISTS return_policy text,
  ADD COLUMN IF NOT EXISTS attributes jsonb,
  ADD COLUMN IF NOT EXISTS size text,
  ADD COLUMN IF NOT EXISTS color text;

-- Add missing columns to chats
ALTER TABLE public.chats
  ADD COLUMN IF NOT EXISTS last_message text,
  ADD COLUMN IF NOT EXISTS buyer_unread integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS seller_unread integer NOT NULL DEFAULT 0;

-- Add missing columns to reviews
ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS product_id uuid REFERENCES public.products(id),
  ADD COLUMN IF NOT EXISTS seller_reply text,
  ADD COLUMN IF NOT EXISTS likes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS body text;

-- Migrate any existing comment → body (if there's a comment column from old schema)
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'reviews' AND column_name = 'comment') THEN
    UPDATE public.reviews SET body = comment WHERE body IS NULL;
    ALTER TABLE public.reviews DROP COLUMN IF EXISTS comment;
  END IF;
END $$;

-- Add missing columns to messages
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS offer_status text CHECK (offer_status IN ('pending', 'accepted', 'declined'));

-- ============================================================
-- Missing tables
-- ============================================================

-- Blocked users
CREATE TABLE IF NOT EXISTS public.blocked_users (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  blocker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT blocked_users_pkey PRIMARY KEY (id),
  CONSTRAINT blocked_users_unique UNIQUE (blocker_id, blocked_id)
);

-- Reports
CREATE TABLE IF NOT EXISTS public.reports (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reported_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  reason text NOT NULL CHECK (char_length(reason) >= 1 AND char_length(reason) <= 200),
  details text CHECK (char_length(details) <= 2000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'dismissed', 'actioned')),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT reports_pkey PRIMARY KEY (id)
);

-- Achievements
CREATE TABLE IF NOT EXISTS public.achievements (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  description text,
  icon text,
  earned_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT achievements_pkey PRIMARY KEY (id)
);

-- Seller verification
CREATE TABLE IF NOT EXISTS public.seller_verification (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  id_document_url text,
  selfie_url text,
  notes text,
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT seller_verification_pkey PRIMARY KEY (id)
);

-- ============================================================
-- Indexes
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_blocked_users_blocker ON public.blocked_users(blocker_id);
CREATE INDEX IF NOT EXISTS idx_blocked_users_blocked ON public.blocked_users(blocked_id);
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON public.reports(reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON public.reports(status);
CREATE INDEX IF NOT EXISTS idx_achievements_user ON public.achievements(user_id);
CREATE INDEX IF NOT EXISTS idx_seller_verification_user ON public.seller_verification(user_id);
CREATE INDEX IF NOT EXISTS idx_products_is_boosted ON public.products(is_boosted);
CREATE INDEX IF NOT EXISTS idx_products_tags ON public.products USING GIN(tags);
CREATE INDEX IF NOT EXISTS idx_profiles_handle ON public.profiles(handle);
CREATE INDEX IF NOT EXISTS idx_follows_follower ON public.follows(follower_id);
CREATE INDEX IF NOT EXISTS idx_follows_following ON public.follows(following_id);

-- ============================================================
-- RLS Policies
-- ============================================================

-- Enable RLS on tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seller_verification ENABLE ROW LEVEL SECURITY;

-- Profiles policies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='profiles' AND policyname='Public profiles are viewable by everyone') THEN
    CREATE POLICY "Public profiles are viewable by everyone" ON public.profiles FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='profiles' AND policyname='Users can update their own profile') THEN
    CREATE POLICY "Users can update their own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='profiles' AND policyname='Users can insert their own profile') THEN
    CREATE POLICY "Users can insert their own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
  END IF;
END $$;

-- Products policies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='products' AND policyname='Products are viewable by everyone') THEN
    CREATE POLICY "Products are viewable by everyone" ON public.products FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='products' AND policyname='Sellers can manage their own products') THEN
    CREATE POLICY "Sellers can manage their own products" ON public.products FOR ALL USING (auth.uid() = seller_id);
  END IF;
END $$;

-- Categories policies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='categories' AND policyname='Categories are viewable by everyone') THEN
    CREATE POLICY "Categories are viewable by everyone" ON public.categories FOR SELECT USING (true);
  END IF;
END $$;

-- Chats policies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='chats' AND policyname='Users can view their own chats') THEN
    CREATE POLICY "Users can view their own chats" ON public.chats FOR SELECT USING (auth.uid() = buyer_id OR auth.uid() = seller_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='chats' AND policyname='Buyers can create chats') THEN
    CREATE POLICY "Buyers can create chats" ON public.chats FOR INSERT WITH CHECK (auth.uid() = buyer_id);
  END IF;
END $$;

-- Messages policies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='messages' AND policyname='Users can view messages in their chats') THEN
    CREATE POLICY "Users can view messages in their chats" ON public.messages FOR SELECT USING (
      EXISTS (SELECT 1 FROM public.chats WHERE id = chat_id AND (buyer_id = auth.uid() OR seller_id = auth.uid()))
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='messages' AND policyname='Users can send messages in their chats') THEN
    CREATE POLICY "Users can send messages in their chats" ON public.messages FOR INSERT WITH CHECK (
      auth.uid() = sender_id AND
      EXISTS (SELECT 1 FROM public.chats WHERE id = chat_id AND (buyer_id = auth.uid() OR seller_id = auth.uid()))
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='messages' AND policyname='Users can update messages in their chats') THEN
    CREATE POLICY "Users can update messages in their chats" ON public.messages FOR UPDATE USING (
      EXISTS (SELECT 1 FROM public.chats WHERE id = chat_id AND (buyer_id = auth.uid() OR seller_id = auth.uid()))
    );
  END IF;
END $$;

-- Reviews policies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='reviews' AND policyname='Reviews are viewable by everyone') THEN
    CREATE POLICY "Reviews are viewable by everyone" ON public.reviews FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='reviews' AND policyname='Buyers can create reviews') THEN
    CREATE POLICY "Buyers can create reviews" ON public.reviews FOR INSERT WITH CHECK (auth.uid() = buyer_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='reviews' AND policyname='Buyers can update their reviews') THEN
    CREATE POLICY "Buyers can update their reviews" ON public.reviews FOR UPDATE USING (auth.uid() = buyer_id);
  END IF;
END $$;

-- Follows policies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='follows' AND policyname='Follows are viewable by everyone') THEN
    CREATE POLICY "Follows are viewable by everyone" ON public.follows FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='follows' AND policyname='Users can manage their own follows') THEN
    CREATE POLICY "Users can manage their own follows" ON public.follows FOR ALL USING (auth.uid() = follower_id);
  END IF;
END $$;

-- Favorites policies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='favorites' AND policyname='Users can manage their own favorites') THEN
    CREATE POLICY "Users can manage their own favorites" ON public.favorites FOR ALL USING (auth.uid() = user_id);
  END IF;
END $$;

-- Blocked users policies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='blocked_users' AND policyname='Users can manage their own blocks') THEN
    CREATE POLICY "Users can manage their own blocks" ON public.blocked_users FOR ALL USING (auth.uid() = blocker_id);
  END IF;
END $$;

-- Reports policies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='reports' AND policyname='Users can create reports') THEN
    CREATE POLICY "Users can create reports" ON public.reports FOR INSERT WITH CHECK (auth.uid() = reporter_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='reports' AND policyname='Users can view their own reports') THEN
    CREATE POLICY "Users can view their own reports" ON public.reports FOR SELECT USING (auth.uid() = reporter_id);
  END IF;
END $$;

-- Achievements policies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='achievements' AND policyname='Anyone can view achievements') THEN
    CREATE POLICY "Anyone can view achievements" ON public.achievements FOR SELECT USING (true);
  END IF;
END $$;

-- Seller verification policies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='seller_verification' AND policyname='Users can view their own verification') THEN
    CREATE POLICY "Users can view their own verification" ON public.seller_verification FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='seller_verification' AND policyname='Users can insert their own verification') THEN
    CREATE POLICY "Users can insert their own verification" ON public.seller_verification FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='seller_verification' AND policyname='Users can update their own verification') THEN
    CREATE POLICY "Users can update their own verification" ON public.seller_verification FOR UPDATE USING (auth.uid() = user_id AND status = 'pending');
  END IF;
END $$;

-- ============================================================
-- DB Triggers for auto-updating counts
-- ============================================================

-- Auto-update follower/following counts when follows changes
CREATE OR REPLACE FUNCTION public.update_follow_counts()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.profiles SET following_count = following_count + 1 WHERE id = NEW.follower_id;
    UPDATE public.profiles SET followers_count = followers_count + 1 WHERE id = NEW.following_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.profiles SET following_count = GREATEST(0, following_count - 1) WHERE id = OLD.follower_id;
    UPDATE public.profiles SET followers_count = GREATEST(0, followers_count - 1) WHERE id = OLD.following_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_follow_counts ON public.follows;
CREATE TRIGGER trg_follow_counts
  AFTER INSERT OR DELETE ON public.follows
  FOR EACH ROW EXECUTE FUNCTION public.update_follow_counts();

-- Auto-update favorite count on products
CREATE OR REPLACE FUNCTION public.update_favorite_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.products SET favorite_count = favorite_count + 1 WHERE id = NEW.product_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.products SET favorite_count = GREATEST(0, favorite_count - 1) WHERE id = OLD.product_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_favorite_count ON public.favorites;
CREATE TRIGGER trg_favorite_count
  AFTER INSERT OR DELETE ON public.favorites
  FOR EACH ROW EXECUTE FUNCTION public.update_favorite_count();

-- Auto-update chat.last_message and unread counts when message inserted
CREATE OR REPLACE FUNCTION public.update_chat_on_message()
RETURNS TRIGGER AS $$
DECLARE
  v_buyer_id uuid;
  v_seller_id uuid;
BEGIN
  SELECT buyer_id, seller_id INTO v_buyer_id, v_seller_id FROM public.chats WHERE id = NEW.chat_id;
  UPDATE public.chats SET
    last_message = CASE WHEN NEW.kind = 'text' THEN LEFT(NEW.body, 100)
                        WHEN NEW.kind = 'image' THEN 'Image'
                        WHEN NEW.kind = 'location' THEN 'Location'
                        WHEN NEW.kind = 'offer' THEN 'Offer'
                        ELSE LEFT(NEW.body, 100) END,
    last_message_at = NEW.created_at,
    buyer_unread = CASE WHEN NEW.sender_id = v_seller_id THEN buyer_unread + 1 ELSE buyer_unread END,
    seller_unread = CASE WHEN NEW.sender_id = v_buyer_id THEN seller_unread + 1 ELSE seller_unread END
  WHERE id = NEW.chat_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_chat_on_message ON public.messages;
CREATE TRIGGER trg_chat_on_message
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.update_chat_on_message();

-- Auto-reset unread count when messages are read
CREATE OR REPLACE FUNCTION public.reset_unread_on_read()
RETURNS TRIGGER AS $$
DECLARE
  v_buyer_id uuid;
  v_seller_id uuid;
BEGIN
  IF NEW.read_at IS NOT NULL AND OLD.read_at IS NULL THEN
    SELECT buyer_id, seller_id INTO v_buyer_id, v_seller_id FROM public.chats WHERE id = NEW.chat_id;
    IF NEW.sender_id != v_buyer_id THEN
      UPDATE public.chats SET buyer_unread = 0 WHERE id = NEW.chat_id;
    ELSE
      UPDATE public.chats SET seller_unread = 0 WHERE id = NEW.chat_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_reset_unread ON public.messages;
CREATE TRIGGER trg_reset_unread
  AFTER UPDATE OF read_at ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.reset_unread_on_read();

-- Auto-update review stats on profiles
CREATE OR REPLACE FUNCTION public.update_seller_rating()
RETURNS TRIGGER AS $$
DECLARE
  v_avg numeric;
  v_count integer;
BEGIN
  SELECT AVG(rating), COUNT(*) INTO v_avg, v_count
  FROM public.reviews WHERE seller_id = COALESCE(NEW.seller_id, OLD.seller_id);
  UPDATE public.profiles SET
    rating = COALESCE(v_avg, 0),
    review_count = COALESCE(v_count, 0)
  WHERE id = COALESCE(NEW.seller_id, OLD.seller_id);
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_seller_rating ON public.reviews;
CREATE TRIGGER trg_seller_rating
  AFTER INSERT OR UPDATE OR DELETE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.update_seller_rating();

-- ============================================================
-- Seed default categories if not present
-- ============================================================
INSERT INTO public.categories (slug, name, icon, sort_order) VALUES
  ('women', 'Women', 'Shirt', 1),
  ('men', 'Men', 'Shirt', 2),
  ('home', 'Home', 'Home', 3),
  ('beauty', 'Beauty', 'Heart', 4),
  ('electronics', 'Electronics', 'Monitor', 5),
  ('sports', 'Sports', 'Activity', 6),
  ('books', 'Books', 'BookOpen', 7),
  ('toys', 'Toys', 'Gift', 8)
ON CONFLICT (slug) DO NOTHING;
