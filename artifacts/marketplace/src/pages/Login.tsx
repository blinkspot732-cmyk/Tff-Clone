import { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, ShoppingBag, Mail, Lock, KeyRound, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { signIn, signInWithGoogle, resetPassword, sendEmailOTP, verifyEmailOTP } from '@/services/auth';
import { getDeviceFingerprint } from '@/lib/deviceFingerprint';
import { registerDevice, isDeviceRegistered } from '@/services/auth';
import { useAuth } from '@/contexts/AuthContext';
import { Link } from 'wouter';
import { supabase } from '@/lib/supabase';

const ATTEMPT_KEY = 'mp_login_attempts';
const MAX_ATTEMPTS = 3;
const LOCKOUT_WINDOW_MS = 30 * 60 * 1000;

interface AttemptRecord { count: number; ts: number; email: string }

function getAttempts(): AttemptRecord {
  try { return JSON.parse(localStorage.getItem(ATTEMPT_KEY) ?? '{}') as AttemptRecord; } catch { return { count: 0, ts: 0, email: '' }; }
}
function setAttempts(r: AttemptRecord) { localStorage.setItem(ATTEMPT_KEY, JSON.stringify(r)); }
function clearAttempts() { localStorage.removeItem(ATTEMPT_KEY); }

const schema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  remember: z.boolean().optional(),
});

type FormData = z.infer<typeof schema>;

type Mode = 'login' | 'forgot' | 'otp' | 'device-otp';

export default function Login() {
  const [, setLocation] = useLocation();
  const { setGuest } = useAuth();
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<Mode>('login');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpReason, setOtpReason] = useState<'lockout' | 'new-device'>('lockout');

  const { register, handleSubmit, formState: { errors }, getValues } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  // Check for OAuth callback
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setLocation('/');
    });
  }, [setLocation]);

  const onSubmit = async (data: FormData) => {
    const rec = getAttempts();
    const now = Date.now();

    if (rec.email !== data.email || now - rec.ts > LOCKOUT_WINDOW_MS) {
      clearAttempts();
    }

    const fresh = getAttempts();
    if (fresh.count >= MAX_ATTEMPTS) {
      setOtpEmail(data.email);
      setOtpReason('lockout');
      setLoading(true);
      try {
        await sendEmailOTP(data.email);
        setMode('otp');
        toast.info('Too many failed attempts. We sent a verification code to your email.');
      } catch { toast.error('Failed to send code. Try again in 30 minutes.'); }
      finally { setLoading(false); }
      return;
    }

    setLoading(true);
    try {
      const result = await signIn(data.email, data.password);
      clearAttempts();

      const fp = await getDeviceFingerprint();
      const userId = result.user?.id;
      if (userId) {
        const registered = await isDeviceRegistered(fp, userId);
        if (!registered) {
          // New device — require OTP before allowing access
          setOtpEmail(data.email);
          setOtpReason('new-device');
          await sendEmailOTP(data.email);
          setMode('device-otp');
          toast.info('New device detected. Check your email for a verification code.', { duration: 6000 });
          sessionStorage.setItem('pending_fp', fp);
          sessionStorage.setItem('pending_uid', userId);
          // Sign out to prevent bypassing device OTP
          await supabase.auth.signOut();
          return;
        }
      }

      setLocation('/');
    } catch (e: unknown) {
      const msg = (e as Error).message || 'Invalid credentials';
      const cur = getAttempts();
      const newCount = (cur.email === data.email ? cur.count : 0) + 1;
      setAttempts({ count: newCount, ts: Date.now(), email: data.email });
      const remaining = MAX_ATTEMPTS - newCount;
      if (remaining > 0) {
        toast.error(`${msg}. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`);
      } else {
        setOtpEmail(data.email);
        setOtpReason('lockout');
        try {
          await sendEmailOTP(data.email);
          setMode('otp');
          toast.warning('Account temporarily locked. We emailed you a one-time code.');
        } catch { toast.error(msg); }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async () => {
    if (!forgotEmail) { toast.error('Enter your email'); return; }
    setForgotLoading(true);
    try {
      await resetPassword(forgotEmail);
      toast.success('Password reset link sent. Check your inbox.');
      setMode('login');
    } catch (e: unknown) { toast.error((e as Error).message); }
    finally { setForgotLoading(false); }
  };

  const handleOTPVerify = async () => {
    if (otpCode.length < 6) { toast.error('Enter the full verification code'); return; }
    setOtpLoading(true);
    try {
      await verifyEmailOTP(otpEmail, otpCode);
      clearAttempts();

      if (otpReason === 'new-device') {
        // Re-sign in since we signed out to prevent bypass
        const fp = sessionStorage.getItem('pending_fp') ?? '';
        const uid = sessionStorage.getItem('pending_uid') ?? '';
        if (fp && uid) {
          await registerDevice(fp, uid);
        }
        sessionStorage.removeItem('pending_fp');
        sessionStorage.removeItem('pending_uid');
        toast.success('Device verified! Please sign in again.');
        setMode('login');
        setOtpCode('');
        return;
      }

      toast.success('Verified! Signing you in…');
      setLocation('/');
    } catch (e: unknown) { toast.error((e as Error).message || 'Invalid or expired code'); }
    finally { setOtpLoading(false); }
  };

  const handleResendOTP = async () => {
    if (!otpEmail) return;
    setOtpSending(true);
    try {
      await sendEmailOTP(otpEmail);
      toast.success('New code sent to your email');
    } catch { toast.error('Could not resend code'); }
    finally { setOtpSending(false); }
  };

  const handleGoogle = async () => {
    try {
      await signInWithGoogle();
    } catch (e: unknown) {
      toast.error((e as Error).message || 'Google sign-in failed');
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary shadow-lg shadow-primary/30 mb-4">
            <ShoppingBag size={30} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-foreground font-['Poppins']">Welcome back</h1>
          <p className="text-muted-foreground mt-1 text-sm">Sign in to your marketplace account</p>
        </div>

        <div className="bg-white dark:bg-card rounded-3xl shadow-lg border border-border p-6 space-y-5">

          {/* ── Forgot password ── */}
          {mode === 'forgot' && (
            <div className="space-y-4">
              <h2 className="font-semibold text-foreground">Reset Password</h2>
              <p className="text-sm text-muted-foreground">Enter your email and we'll send a reset link.</p>
              <input type="email" placeholder="Your email address" value={forgotEmail}
                onChange={e => setForgotEmail(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm" />
              <button onClick={handleForgot} disabled={forgotLoading} className="w-full btn-primary">
                {forgotLoading ? 'Sending…' : 'Send Reset Link'}
              </button>
              <button onClick={() => setMode('login')} className="w-full text-sm text-muted-foreground hover:text-foreground transition-colors">Back to Sign In</button>
            </div>
          )}

          {/* ── Lockout OTP (bypassable — can go back) ── */}
          {mode === 'otp' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center flex-shrink-0">
                  <KeyRound size={20} className="text-amber-600" />
                </div>
                <div>
                  <h2 className="font-semibold text-foreground">Account temporarily locked</h2>
                  <p className="text-xs text-muted-foreground">Too many failed sign-in attempts.</p>
                </div>
              </div>
              <div className="bg-amber-50 dark:bg-amber-950/30 rounded-xl p-4 text-sm text-amber-700 dark:text-amber-300">
                We sent a one-time code to <strong>{otpEmail}</strong>. Enter it below to verify it's you.
              </div>
              <input type="text" inputMode="numeric" maxLength={8} placeholder="Verification code"
                value={otpCode} onChange={e => setOtpCode(e.target.value.replace(/\D/g, ''))}
                className="w-full text-center text-2xl font-bold tracking-widest px-4 py-4 rounded-xl border border-input bg-secondary/40 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40" />
              <button onClick={handleOTPVerify} disabled={otpLoading} className="w-full btn-primary">
                {otpLoading ? 'Verifying…' : 'Verify Code'}
              </button>
              <div className="flex items-center justify-between text-xs">
                <button onClick={() => { setMode('login'); setOtpCode(''); }}
                  className="text-muted-foreground hover:text-foreground transition-colors">
                  Back to Sign In
                </button>
                <button onClick={handleResendOTP} disabled={otpSending} className="text-primary font-medium">
                  {otpSending ? 'Sending…' : 'Resend code'}
                </button>
              </div>
            </div>
          )}

          {/* ── Device OTP — NON-BYPASSABLE ── */}
          {mode === 'device-otp' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center flex-shrink-0">
                  <AlertTriangle size={20} className="text-blue-600" />
                </div>
                <div>
                  <h2 className="font-semibold text-foreground">New device detected</h2>
                  <p className="text-xs text-muted-foreground">Verify your identity to continue.</p>
                </div>
              </div>
              <div className="bg-blue-50 dark:bg-blue-950/30 rounded-xl p-4 space-y-2">
                <p className="text-sm text-blue-800 dark:text-blue-200 font-medium">Security check required</p>
                <p className="text-xs text-blue-700 dark:text-blue-300">
                  A verification code was sent to <strong>{otpEmail}</strong>. This step is required to protect your account from unauthorized access on new devices.
                </p>
              </div>
              <input type="text" inputMode="numeric" maxLength={8} placeholder="Verification code"
                value={otpCode} onChange={e => setOtpCode(e.target.value.replace(/\D/g, ''))}
                className="w-full text-center text-2xl font-bold tracking-widest px-4 py-4 rounded-xl border-2 border-blue-200 dark:border-blue-800 bg-secondary/40 text-foreground focus:outline-none focus:ring-2 focus:ring-blue-400/40" />
              <button onClick={handleOTPVerify} disabled={otpLoading} className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-base transition-colors disabled:opacity-60">
                {otpLoading ? 'Verifying…' : 'Verify & Continue'}
              </button>
              <button onClick={handleResendOTP} disabled={otpSending} className="w-full text-sm text-primary font-medium hover:opacity-80 disabled:opacity-60">
                {otpSending ? 'Sending…' : "Didn't receive it? Resend code"}
              </button>
              <p className="text-xs text-center text-muted-foreground">
                Check your spam folder if you don't see it. The code expires in 10 minutes.
              </p>
            </div>
          )}

          {/* ── Main login form ── */}
          {mode === 'login' && (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input {...register('email')} type="email" placeholder="Email address"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm" />
                </div>
                {errors.email && <p className="text-xs text-destructive mt-1">{errors.email.message}</p>}
              </div>

              <div>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input {...register('password')} type={showPass ? 'text' : 'password'} placeholder="Password"
                    className="w-full pl-10 pr-11 py-3 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm" />
                  <button type="button" onClick={() => setShowPass(p => !p)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.password && <p className="text-xs text-destructive mt-1">{errors.password.message}</p>}
              </div>

              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer select-text">
                  <input {...register('remember')} type="checkbox" className="rounded accent-primary" />
                  Remember me
                </label>
                <button type="button" onClick={() => { setForgotEmail(getValues('email') || ''); setMode('forgot'); }}
                  className="text-sm text-primary font-medium hover:opacity-80">
                  Forgot password?
                </button>
              </div>

              <button type="submit" disabled={loading} className="w-full btn-primary py-3.5 text-base">
                {loading ? 'Signing in…' : 'Sign In'}
              </button>
            </form>
          )}

          {mode === 'login' && (
            <>
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-border" />
                <span className="text-xs text-muted-foreground">or continue with</span>
                <div className="flex-1 h-px bg-border" />
              </div>

              <button
                onClick={handleGoogle}
                className="w-full flex items-center justify-center gap-2.5 py-3 rounded-xl border border-border bg-white dark:bg-secondary hover:bg-secondary/80 transition-colors text-sm font-medium text-foreground"
              >
                <svg width="18" height="18" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Continue with Google
              </button>

              <button
                onClick={() => { setGuest(true); setLocation('/'); }}
                className="w-full py-3 rounded-xl border border-border text-sm text-muted-foreground hover:bg-secondary transition-colors"
              >
                Continue as Guest
              </button>
            </>
          )}
        </div>

        <p className="text-center text-sm text-muted-foreground mt-5">
          Don't have an account?{' '}
          <Link href="/register" className="text-primary font-semibold hover:opacity-80">Sign up</Link>
        </p>
      </div>
    </div>
  );
}
