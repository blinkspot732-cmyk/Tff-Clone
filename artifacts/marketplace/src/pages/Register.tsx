import { useState } from 'react';
import { useLocation } from 'wouter';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ShoppingBag, User, Mail, Lock, Eye, EyeOff, AtSign, AlertTriangle, X } from 'lucide-react';
import { toast } from 'sonner';
import { signUp, countAccountsOnDevice, registerDevice } from '@/services/auth';
import { getDeviceFingerprint } from '@/lib/deviceFingerprint';
import { isDisposableEmail, getEmailRejectionReason } from '@/lib/disposableEmails';
import { Link } from 'wouter';

const MAX_DEVICE_ACCOUNTS = 2;

const schema = z.object({
  displayName: z.string().min(2, 'Full name must be at least 2 characters'),
  handle: z
    .string()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username too long')
    .regex(/^[a-z]/, 'Username must start with a lowercase letter')
    .regex(/^[a-z0-9_]+$/, 'Only lowercase letters, numbers, and underscores allowed'),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string(),
  terms: z.boolean().refine(v => v, 'You must accept the terms'),
}).refine(d => d.password === d.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

type FormData = z.infer<typeof schema>;

interface BlockedModal {
  type: 'device-limit' | 'disposable-email';
  email?: string;
}

export default function Register() {
  const [, setLocation] = useLocation();
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [blocked, setBlocked] = useState<BlockedModal | null>(null);

  const { register, handleSubmit, formState: { errors }, watch } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { terms: false },
  });

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    try {
      // 1. Disposable email check
      if (isDisposableEmail(data.email)) {
        setBlocked({ type: 'disposable-email', email: data.email });
        return;
      }

      // 2. Device limit check
      const fp = await getDeviceFingerprint();
      const count = await countAccountsOnDevice(fp);
      if (count >= MAX_DEVICE_ACCOUNTS) {
        setBlocked({ type: 'device-limit' });
        return;
      }

      // 3. Sign up
      const result = await signUp(data.email, data.password, data.handle, data.displayName);

      // 4. Register device
      if (result.user) {
        await registerDevice(fp, result.user.id);
      }

      toast.success('Account created! Please check your email to verify.');
      setLocation('/login');
    } catch (e: unknown) {
      const msg = (e as Error).message;
      if (msg === 'DISPOSABLE_EMAIL') {
        setBlocked({ type: 'disposable-email', email: data.email });
      } else {
        toast.error(msg || 'Registration failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 py-8">
      <div className="w-full max-w-md">

        {/* Device limit modal */}
        {blocked?.type === 'device-limit' && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white dark:bg-card rounded-3xl p-6 max-w-sm w-full shadow-2xl">
              <div className="flex items-start justify-between mb-4">
                <div className="w-12 h-12 rounded-2xl bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
                  <AlertTriangle size={24} className="text-red-600" />
                </div>
                <button onClick={() => setBlocked(null)} className="text-muted-foreground"><X size={20} /></button>
              </div>
              <h2 className="text-lg font-bold text-foreground mb-2">Account limit reached</h2>
              <p className="text-sm text-muted-foreground mb-4">
                Our policy allows a maximum of <strong>{MAX_DEVICE_ACCOUNTS} accounts per device</strong> to protect our community from fraud and abuse. This device has already reached its account limit.
              </p>
              <div className="bg-secondary/60 rounded-2xl p-4 mb-4 space-y-2">
                <p className="text-xs font-semibold text-foreground">Why this policy exists:</p>
                <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
                  <li>Prevents fake reviews and manipulation</li>
                  <li>Protects sellers from fraudulent buyers</li>
                  <li>Keeps our marketplace trustworthy</li>
                </ul>
              </div>
              <button onClick={() => { setBlocked(null); setLocation('/login'); }}
                className="w-full btn-primary">Sign in to an existing account</button>
              <button onClick={() => setBlocked(null)}
                className="w-full mt-2 py-2.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
                Close
              </button>
            </div>
          </div>
        )}

        {/* Disposable email modal */}
        {blocked?.type === 'disposable-email' && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white dark:bg-card rounded-3xl p-6 max-w-sm w-full shadow-2xl">
              <div className="flex items-start justify-between mb-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
                  <Mail size={24} className="text-amber-600" />
                </div>
                <button onClick={() => setBlocked(null)} className="text-muted-foreground"><X size={20} /></button>
              </div>
              <h2 className="text-lg font-bold text-foreground mb-2">Email address not accepted</h2>
              <p className="text-sm text-muted-foreground mb-4 whitespace-pre-line">
                {getEmailRejectionReason(blocked.email ?? '')}
              </p>
              <button onClick={() => setBlocked(null)} className="w-full btn-primary">
                Use a different email
              </button>
            </div>
          </div>
        )}

        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary shadow-lg shadow-primary/30 mb-4">
            <ShoppingBag size={30} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-foreground font-['Poppins']">Create account</h1>
          <p className="text-muted-foreground mt-1 text-sm">Join thousands of buyers and sellers</p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="bg-white dark:bg-card rounded-3xl shadow-lg border border-border p-6 space-y-4">

          {/* Display name */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Full Name</label>
            <div className="relative">
              <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input {...register('displayName')} type="text" placeholder="Your full name"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm" />
            </div>
            {errors.displayName && <p className="text-xs text-destructive mt-1">{errors.displayName.message}</p>}
          </div>

          {/* Handle */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Username</label>
            <div className="relative">
              <AtSign size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input {...register('handle')} type="text" placeholder="starts with a letter, e.g. sara_sells"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm" />
            </div>
            {errors.handle && <p className="text-xs text-destructive mt-1">{errors.handle.message}</p>}
            <p className="text-xs text-muted-foreground mt-1">Lowercase letters, numbers and underscores only</p>
          </div>

          {/* Email */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Email</label>
            <div className="relative">
              <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input {...register('email')} type="email" placeholder="your@email.com"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm" />
            </div>
            {errors.email && <p className="text-xs text-destructive mt-1">{errors.email.message}</p>}
          </div>

          {/* Password */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Password</label>
            <div className="relative">
              <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input {...register('password')} type={showPass ? 'text' : 'password'} placeholder="At least 8 characters"
                className="w-full pl-10 pr-11 py-3 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm" />
              <button type="button" onClick={() => setShowPass(p => !p)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">
                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {errors.password && <p className="text-xs text-destructive mt-1">{errors.password.message}</p>}
          </div>

          {/* Confirm password */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Confirm Password</label>
            <div className="relative">
              <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input {...register('confirmPassword')} type={showPass ? 'text' : 'password'} placeholder="Repeat password"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm" />
            </div>
            {errors.confirmPassword && <p className="text-xs text-destructive mt-1">{errors.confirmPassword.message}</p>}
          </div>

          {/* Terms */}
          <label className="flex items-start gap-3 cursor-pointer select-text">
            <input {...register('terms')} type="checkbox" className="mt-0.5 rounded accent-primary" />
            <span className="text-xs text-muted-foreground">
              By signing up you agree to our{' '}
              <span className="text-primary font-medium">Terms of Service</span> and{' '}
              <span className="text-primary font-medium">Privacy Policy</span>
            </span>
          </label>
          {errors.terms && <p className="text-xs text-destructive">{errors.terms.message}</p>}

          <button type="submit" disabled={loading} className="w-full btn-primary py-3.5 text-base mt-2">
            {loading ? 'Creating account…' : 'Create Account'}
          </button>
        </form>

        <p className="text-center text-sm text-muted-foreground mt-5">
          Already have an account?{' '}
          <Link href="/login" className="text-primary font-semibold hover:opacity-80">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
