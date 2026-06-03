import { supabase, type Product } from '@/lib/supabase';
import { offlineDB } from '@/lib/db';

const PRODUCT_SELECT = `
  *,
  profiles!seller_id(id, handle, display_name, avatar_url, verified, rating, location, is_online),
  product_images(id, url, sort_order)
`;

export async function getProducts(opts?: {
  category?: string;
  limit?: number;
  offset?: number;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  condition?: string;
  location?: string;
  userId?: string;
}): Promise<Product[]> {
  let query = supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('status', 'active')
    .order('is_boosted', { ascending: false })
    .order('created_at', { ascending: false });

  if (opts?.category) query = query.eq('category_id', opts.category);
  if (opts?.search) query = query.ilike('title', `%${opts.search}%`);
  if (opts?.minPrice !== undefined) query = query.gte('price_cents', opts.minPrice * 100);
  if (opts?.maxPrice !== undefined) query = query.lte('price_cents', opts.maxPrice * 100);
  if (opts?.condition) query = query.eq('condition', opts.condition);
  if (opts?.location) query = query.ilike('location', `%${opts.location}%`);
  if (opts?.userId) query = query.eq('seller_id', opts.userId);
  query = query.limit(opts?.limit ?? 20);
  if (opts?.offset) query = query.range(opts.offset, opts.offset + (opts.limit ?? 20) - 1);

  const { data, error } = await query;
  if (error) return offlineDB.getProducts();
  const products = data as Product[];
  offlineDB.saveProducts(products);
  return products;
}

export async function getFeaturedProducts(): Promise<Product[]> {
  const { data } = await supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('status', 'active')
    .eq('is_featured', true)
    .order('created_at', { ascending: false })
    .limit(8);
  return (data ?? []) as Product[];
}

export async function getProduct(id: string): Promise<Product | null> {
  const { data, error } = await supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('id', id)
    .single();
  if (error) return null;
  // Increment view count (fire-and-forget)
  supabase.from('products').update({ view_count: (data.view_count ?? 0) + 1 }).eq('id', id).then(() => {});
  return data as Product;
}

export async function getSellerProducts(sellerId: string, status?: string): Promise<Product[]> {
  let query = supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('seller_id', sellerId)
    .order('created_at', { ascending: false });
  if (status) query = query.eq('status', status);
  else query = query.in('status', ['active', 'sold', 'archived']);
  const { data } = await query;
  return (data ?? []) as Product[];
}

export async function createProduct(
  product: {
    title: string;
    description: string;
    price_cents: number;
    original_price_cents?: number | null;
    category_id?: string | null;
    condition: string;
    brand?: string | null;
    location?: string | null;
    is_negotiable?: boolean;
    is_boosted?: boolean;
    stock?: number;
    tags?: string[] | null;
    attributes?: Record<string, string> | null;
    delivery_options?: string[] | null;
    return_policy?: string | null;
    status?: string;
  },
  images: string[]
): Promise<Product> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data, error } = await supabase
    .from('products')
    .insert({ ...product, seller_id: user.id })
    .select()
    .single();
  if (error) throw error;

  if (images.length > 0) {
    await supabase.from('product_images').insert(
      images.map((url, i) => ({ product_id: data.id, url, sort_order: i }))
    );
  }
  return data as Product;
}

export async function updateProduct(id: string, updates: Partial<Product>): Promise<void> {
  const { error } = await supabase.from('products').update(updates).eq('id', id);
  if (error) throw error;
}

export async function deleteProduct(id: string): Promise<void> {
  const { error } = await supabase.from('products').delete().eq('id', id);
  if (error) throw error;
}

export async function markAsSold(id: string): Promise<void> {
  await supabase.from('products').update({ status: 'sold' }).eq('id', id);
}

export async function archiveProduct(id: string): Promise<void> {
  await supabase.from('products').update({ status: 'archived' }).eq('id', id);
}

export async function toggleFavorite(productId: string): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data: existing } = await supabase
    .from('favorites')
    .select('user_id')
    .eq('user_id', user.id)
    .eq('product_id', productId)
    .maybeSingle();

  if (existing) {
    await supabase.from('favorites').delete().eq('user_id', user.id).eq('product_id', productId);
    return false;
  } else {
    await supabase.from('favorites').insert({ user_id: user.id, product_id: productId });
    return true;
  }
}

export async function getFavorites(userId: string): Promise<Product[]> {
  const { data } = await supabase
    .from('favorites')
    .select(`product_id, products(${PRODUCT_SELECT})`)
    .eq('user_id', userId);
  return (data ?? []).map((f: { products: unknown }) => f.products as Product).filter(Boolean) as Product[];
}

export async function isFavorited(productId: string): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase
    .from('favorites')
    .select('user_id')
    .eq('user_id', user.id)
    .eq('product_id', productId)
    .maybeSingle();
  return !!data;
}

export async function uploadProductImage(file: Blob, filename: string): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const path = `products/${user.id}/${Date.now()}-${filename}`;
  const { error } = await supabase.storage.from('product-images').upload(path, file, { contentType: 'image/webp' });
  if (error) throw error;
  const { data: { publicUrl } } = supabase.storage.from('product-images').getPublicUrl(path);
  return publicUrl;
}

export async function searchProducts(query: string): Promise<Product[]> {
  const { data } = await supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('status', 'active')
    .or(`title.ilike.%${query}%,description.ilike.%${query}%`)
    .limit(20);
  return (data ?? []) as Product[];
}

export async function getRelatedProducts(productId: string, categoryId: string): Promise<Product[]> {
  const { data } = await supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('status', 'active')
    .eq('category_id', categoryId)
    .neq('id', productId)
    .limit(8);
  return (data ?? []) as Product[];
}

export async function getCategories() {
  const { data } = await supabase.from('categories').select('*').order('sort_order');
  return data ?? [];
}
