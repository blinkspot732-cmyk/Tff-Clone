import { supabase } from '@/lib/supabase';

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

export async function getMyLatestAppeal(): Promise<Appeal | null> {
  const { data } = await supabase
    .from('appeals')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data as Appeal | null;
}

export async function submitAppeal(text: string): Promise<Appeal> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data: profile } = await supabase.from('profiles').select('suspension_reason').eq('id', user.id).single();

  const { data, error } = await supabase
    .from('appeals')
    .insert({
      user_id: user.id,
      suspension_reason: profile?.suspension_reason ?? null,
      appeal_text: text,
      status: 'pending',
    })
    .select()
    .single();

  if (error) throw error;

  // Trigger AI moderation of appeal
  const { data: { session } } = await supabase.auth.getSession();
  if (session) {
    fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/moderate-appeal`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${session.access_token}`,
        'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ appeal_id: data.id }),
    }).catch(() => {});
  }

  return data as Appeal;
}

export async function getAllAppeals(status?: string): Promise<(Appeal & { profiles?: { handle: string; display_name: string; status: string } })[]> {
  let query = supabase
    .from('appeals')
    .select('*, profiles!user_id(handle, display_name, status, suspension_reason)')
    .order('created_at', { ascending: false });

  if (status) query = query.eq('status', status);

  const { data } = await query.limit(100);
  return (data ?? []) as (Appeal & { profiles?: { handle: string; display_name: string; status: string } })[];
}

export async function adminReviewAppeal(appealId: string, decision: 'approved' | 'rejected', response: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();

  const { data: appeal } = await supabase.from('appeals').select('user_id').eq('id', appealId).single();
  if (!appeal) throw new Error('Appeal not found');

  await supabase.from('appeals').update({
    status: decision,
    admin_response: response,
    reviewed_by: user!.id,
    reviewed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq('id', appealId);

  if (decision === 'approved') {
    await supabase.from('profiles').update({
      status: 'active',
      suspension_reason: null,
      suspended_at: null,
    }).eq('id', appeal.user_id);

    await supabase.from('products').update({ status: 'active' }).eq('seller_id', appeal.user_id).eq('status', 'archived');
  }

  await supabase.from('notifications').insert({
    user_id: appeal.user_id,
    kind: `appeal_${decision}`,
    title: decision === 'approved' ? 'Appeal Approved' : 'Appeal Rejected',
    body: response,
    link: '/appeals',
  });
}

export async function getAdminMessages(): Promise<{ id: string; subject: string; body: string; read_at: string | null; created_at: string }[]> {
  const { data } = await supabase
    .from('admin_messages')
    .select('id, subject, body, read_at, created_at')
    .order('created_at', { ascending: false });
  return data ?? [];
}

export async function markAdminMessageRead(id: string): Promise<void> {
  await supabase.from('admin_messages').update({ read_at: new Date().toISOString() }).eq('id', id);
}
