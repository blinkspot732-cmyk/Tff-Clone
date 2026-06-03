import { supabase, type Review } from '@/lib/supabase';

const PROFILE_SELECT = 'id, handle, display_name, avatar_url, verified';

export async function getReviews(sellerId: string): Promise<Review[]> {
  const { data } = await supabase
    .from('reviews')
    .select(`*, profiles!reviewer_id(${PROFILE_SELECT})`)
    .eq('seller_id', sellerId)
    .order('created_at', { ascending: false });
  return (data ?? []) as Review[];
}

export async function createReview(
  sellerId: string,
  productId: string | null,
  rating: number,
  body: string
): Promise<Review> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data, error } = await supabase
    .from('reviews')
    .insert({
      reviewer_id: user.id,
      seller_id: sellerId,
      product_id: productId,
      rating,
      body,
    })
    .select(`*, profiles!reviewer_id(*)`)
    .single();
  if (error) throw error;
  return data as Review;
}

export async function createReviewForOrder(
  sellerId: string,
  orderId: string,
  rating: number,
  body: string
): Promise<Review> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data: existing } = await supabase
    .from('reviews')
    .select('id')
    .eq('order_id', orderId)
    .eq('reviewer_id', user.id)
    .maybeSingle();
  if (existing) throw new Error('You have already reviewed this order');

  const { data: order } = await supabase
    .from('orders')
    .select('product_id')
    .eq('id', orderId)
    .single();

  const { data, error } = await supabase
    .from('reviews')
    .insert({
      reviewer_id: user.id,
      seller_id: sellerId,
      product_id: order?.product_id ?? null,
      order_id: orderId,
      rating,
      body,
    })
    .select(`*, profiles!reviewer_id(*)`)
    .single();
  if (error) throw error;

  try { await supabase.rpc('update_seller_rating', { p_seller_id: sellerId }); } catch { /* non-fatal */ }

  return data as Review;
}

export async function hasReviewedOrder(orderId: string): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase
    .from('reviews')
    .select('id')
    .eq('order_id', orderId)
    .eq('reviewer_id', user.id)
    .maybeSingle();
  return !!data;
}

export async function replyToReview(reviewId: string, reply: string): Promise<void> {
  const { error } = await supabase.from('reviews').update({ seller_reply: reply }).eq('id', reviewId);
  if (error) throw error;
}

export async function likeReview(reviewId: string): Promise<void> {
  const { data } = await supabase.from('reviews').select('likes').eq('id', reviewId).single();
  if (!data) return;
  await supabase.from('reviews').update({ likes: (data.likes ?? 0) + 1 }).eq('id', reviewId);
}

export async function getMyReviews(): Promise<Review[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase
    .from('reviews')
    .select(`*, profiles!reviewer_id(*)`)
    .eq('seller_id', user.id)
    .order('created_at', { ascending: false });
  return (data ?? []) as Review[];
}
