import { supabase, type Profile } from '@/lib/supabase';
import { isDisposableEmail } from '@/lib/disposableEmails';

// ─── Sign Up ───────────────────────────────────────────────
export async function signUp(
  email: string,
  password: string,
  handle: string,
  displayName: string,
  country?: string,
) {
  if (isDisposableEmail(email)) {
    throw new Error('DISPOSABLE_EMAIL');
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { handle, display_name: displayName, country } },
  });
  if (error) throw error;

  // Upsert profile — non-fatal (DB trigger may already handle it)
  if (data.user) {
    const referralCode = `${handle.toUpperCase().slice(0, 4)}${Math.floor(1000 + Math.random() * 9000)}`;
    try {
      await supabase.from('profiles').upsert({
        id: data.user.id,
        handle,
        display_name: displayName,
        email,
        country: country ?? null,
        referral_code: referralCode,
      }, { onConflict: 'id' });
    } catch (_e) {
      // Trigger already created the profile, or non-critical failure
    }
  }
  return data;
}

// ─── Sign In ───────────────────────────────────────────────
export async function signIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

// ─── Google OAuth ──────────────────────────────────────────
export async function signInWithGoogle() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}${import.meta.env.BASE_URL ?? '/'}`,
      queryParams: { access_type: 'offline', prompt: 'consent' },
    },
  });
  if (error) throw error;
  return data;
}

// ─── Sign Out ──────────────────────────────────────────────
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

// ─── OTP ───────────────────────────────────────────────────
export async function sendEmailOTP(email: string) {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (error) throw error;
}

export async function verifyEmailOTP(email: string, token: string) {
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
  return data;
}

export async function sendPhoneOTP(phone: string) {
  const { data, error } = await supabase.auth.signInWithOtp({ phone });
  if (error) throw error;
  return data;
}

export async function verifyPhoneOTP(phone: string, token: string) {
  const { data, error } = await supabase.auth.verifyOtp({ phone, token, type: 'sms' });
  if (error) throw error;
  return data;
}

// ─── Password ──────────────────────────────────────────────
export async function resetPassword(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  if (error) throw error;
}

export async function updatePassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

// ─── User / Profile ────────────────────────────────────────
export async function getCurrentUser() {
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

export async function getSession() {
  const { data: { session } } = await supabase.auth.getSession();
  return session;
}

export async function getCurrentProfile(): Promise<Profile | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).single();
  if (error) return null;
  return data;
}

export async function deleteAccount() {
  const user = await getCurrentUser();
  if (!user) throw new Error('Not authenticated');
  await supabase.from('products').update({ status: 'archived' }).eq('seller_id', user.id);
  await supabase.auth.signOut();
}

// ─── Device registration ────────────────────────────────────
export async function countAccountsOnDevice(fingerprint: string): Promise<number> {
  const { data, error } = await supabase
    .rpc('count_accounts_on_device', { p_fingerprint: fingerprint });
  if (error) return 0;
  return (data as number) ?? 0;
}

export async function registerDevice(fingerprint: string, userId: string): Promise<void> {
  await supabase.from('device_registrations').upsert({
    fingerprint,
    user_id: userId,
    user_agent: navigator.userAgent.slice(0, 255),
  }, { onConflict: 'fingerprint,user_id' });
}

export async function isDeviceRegistered(fingerprint: string, userId: string): Promise<boolean> {
  const { data } = await supabase
    .from('device_registrations')
    .select('id')
    .eq('fingerprint', fingerprint)
    .eq('user_id', userId)
    .maybeSingle();
  return !!data;
}
