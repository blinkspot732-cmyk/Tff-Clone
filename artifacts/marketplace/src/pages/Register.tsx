import { useState } from 'react';
import { useLocation } from 'wouter';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ShoppingBag, User, Mail, Lock, Eye, EyeOff, AtSign, AlertTriangle, X, Globe } from 'lucide-react';
import { toast } from 'sonner';
import { signUp, countAccountsOnDevice, registerDevice } from '@/services/auth';
import { getDeviceFingerprint } from '@/lib/deviceFingerprint';
import { isDisposableEmail, getEmailRejectionReason } from '@/lib/disposableEmails';
import { Link } from 'wouter';
import { COUNTRY_CURRENCY, CURRENCIES } from '@/lib/currency';

const MAX_DEVICE_ACCOUNTS = 2;

// Popular countries for the dropdown (ISO 3166-1 alpha-2 + display names)
const COUNTRIES: { code: string; name: string }[] = [
  { code: '', name: 'Select your country' },
  { code: 'IN', name: '🇮🇳 India' },
  { code: 'NG', name: '🇳🇬 Nigeria' },
  { code: 'GH', name: '🇬🇭 Ghana' },
  { code: 'KE', name: '🇰🇪 Kenya' },
  { code: 'ZA', name: '🇿🇦 South Africa' },
  { code: 'EG', name: '🇪🇬 Egypt' },
  { code: 'AE', name: '🇦🇪 UAE' },
  { code: 'SA', name: '🇸🇦 Saudi Arabia' },
  { code: 'QA', name: '🇶🇦 Qatar' },
  { code: 'KW', name: '🇰🇼 Kuwait' },
  { code: 'BH', name: '🇧🇭 Bahrain' },
  { code: 'OM', name: '🇴🇲 Oman' },
  { code: 'PK', name: '🇵🇰 Pakistan' },
  { code: 'BD', name: '🇧🇩 Bangladesh' },
  { code: 'LK', name: '🇱🇰 Sri Lanka' },
  { code: 'NP', name: '🇳🇵 Nepal' },
  { code: 'GB', name: '🇬🇧 United Kingdom' },
  { code: 'US', name: '🇺🇸 United States' },
  { code: 'CA', name: '🇨🇦 Canada' },
  { code: 'AU', name: '🇦🇺 Australia' },
  { code: 'DE', name: '🇩🇪 Germany' },
  { code: 'FR', name: '🇫🇷 France' },
  { code: 'SG', name: '🇸🇬 Singapore' },
  { code: 'MY', name: '🇲🇾 Malaysia' },
  { code: 'PH', name: '🇵🇭 Philippines' },
  { code: 'TZ', name: '🇹🇿 Tanzania' },
  { code: 'UG', name: '🇺🇬 Uganda' },
  { code: 'ET', name: '🇪🇹 Ethiopia' },
  { code: 'MA', name: '🇲🇦 Morocco' },
  { code: 'TN', name: '🇹🇳 Tunisia' },
  { code: 'DZ', name: '🇩🇿 Algeria' },
  { code: 'SN', name: '🇸🇳 Senegal' },
  { code: 'CI', name: '🇨🇮 Côte d\'Ivoire' },
  { code: 'CM', name: '🇨🇲 Cameroon' },
  { code: 'MU', name: '🇲🇺 Mauritius' },
  { code: 'BR', name: '🇧🇷 Brazil' },
  { code: 'MX', name: '🇲🇽 Mexico' },
  { code: 'JP', name: '🇯🇵 Japan' },
  { code: 'CN', name: '🇨🇳 China' },
  { code: 'KR', name: '🇰🇷 South Korea' },
  { code: 'ID', name: '🇮🇩 Indonesia' },
  { code: 'TH', name: '🇹🇭 Thailand' },
  { code: 'VN', name: '🇻🇳 Vietnam' },
  { code: 'TR', name: '🇹🇷 Turkey' },
  { code: 'RU', name: '🇷🇺 Russia' },
].sort((a, b) => a.code === '' ? -1 : b.code === '' ? 1 : a.name.localeCompare(b.name));

const schema = z.object({
  displayName: z.string().min(2, 'Full name must be at least 2 characters'),
  handle: z
    .string()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username too long')
    .regex(/^[a-z]/, 'Username must start with a lowercase letter')
    .regex(/^[a-z0-9_]+$/, 'Only lowercase letters, numbers, and underscores allowed'),
  email: z.string().email('Enter a valid email address'),
  country: z.string().min(1, 'Select your country'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string(),
  termsAccepted: z.boolean().refine(v => v, 'You must accept our Terms & Conditions'),
  privacyAccepted: z.boolean().refine(v => v, 'You must accept our Privacy Policy'),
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
  const [selectedCountry, setSelectedCountry] = useState('');

  const { register, handleSubmit, formState: { errors }, setValue, watch } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { termsAccepted: false, privacyAccepted: false, country: '' },
  });

  const termsAccepted = watch('termsAccepted');
  const privacyAccepted = watch('privacyAccepted');

  const handleCountryChange = (code: string) => {
    setSelectedCountry(code);
    setValue('country', code);
  };

  const getCurrencyHint = () => {
    if (!selectedCountry) return null;
    const currCode = COUNTRY_CURRENCY[selectedCountry];
    if (!currCode) return null;
    const info = CURRENCIES[currCode];
    if (!info) return null;
    return `${info.name} (${info.code} ${info.symbol})`;
  };

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    try {
      if (isDisposableEmail(data.email)) {
        setBlocked({ type: 'disposable-email', email: data.email });
        return;
      }

      const fp = await getDeviceFingerprint();
      const count = await countAccountsOnDevice(fp);
      if (count >= MAX_DEVICE_ACCOUNTS) {
        setBlocked({ type: 'device-limit' });
        return;
      }

      const result = await signUp(data.email, data.password, data.handle, data.displayName, data.country);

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
                Our policy allows a maximum of <strong>{MAX_DEVICE_ACCOUNTS} accounts per device</strong> to protect our community from fraud and abuse.
              </p>
              <div className="bg-secondary/60 rounded-2xl p-4 mb-4 space-y-2">
                <p className="text-xs font-semibold text-foreground">Why this policy exists:</p>
                <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
                  <li>Prevents fake reviews and manipulation</li>
                  <li>Protects sellers from fraudulent buyers</li>
                  <li>Keeps our marketplace trustworthy</li>
                </ul>
              </div>
              <button onClick={() => { setBlocked(null); setLocation('/login'); }} className="w-full btn-primary">Sign in to an existing account</button>
              <button onClick={() => setBlocked(null)} className="w-full mt-2 py-2.5 text-sm text-muted-foreground hover:text-foreground transition-colors">Close</button>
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
              <button onClick={() => setBlocked(null)} className="w-full btn-primary">Use a different email</button>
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

          {/* Country */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Country</label>
            <div className="relative">
              <Globe size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <select
                value={selectedCountry}
                onChange={e => handleCountryChange(e.target.value)}
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm appearance-none"
              >
                {COUNTRIES.map(c => (
                  <option key={c.code} value={c.code}>{c.name}</option>
                ))}
              </select>
            </div>
            {errors.country && <p className="text-xs text-destructive mt-1">{errors.country.message}</p>}
            {getCurrencyHint() && (
              <p className="text-xs text-muted-foreground mt-1">
                Prices will be shown in <strong>{getCurrencyHint()}</strong>
              </p>
            )}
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

          {/* Terms acceptance */}
          <div className="space-y-2.5 pt-1">
            <label className="flex items-start gap-3 cursor-pointer select-text">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={e => setValue('termsAccepted', e.target.checked)}
                className="mt-0.5 rounded accent-primary flex-shrink-0"
              />
              <span className="text-xs text-muted-foreground leading-relaxed">
                I have read and agree to the{' '}
                <Link href="/terms?tab=buyer" className="text-primary font-medium hover:underline" target="_blank">Buyer Terms & Conditions</Link>
                {' '}and{' '}
                <Link href="/terms?tab=seller" className="text-primary font-medium hover:underline" target="_blank">Seller Terms & Conditions</Link>
              </span>
            </label>
            {errors.termsAccepted && <p className="text-xs text-destructive">{errors.termsAccepted.message}</p>}

            <label className="flex items-start gap-3 cursor-pointer select-text">
              <input
                type="checkbox"
                checked={privacyAccepted}
                onChange={e => setValue('privacyAccepted', e.target.checked)}
                className="mt-0.5 rounded accent-primary flex-shrink-0"
              />
              <span className="text-xs text-muted-foreground leading-relaxed">
                I have read and agree to the{' '}
                <Link href="/terms?tab=privacy" className="text-primary font-medium hover:underline" target="_blank">Privacy Policy</Link>
                {' '}and consent to the collection and processing of my personal data
              </span>
            </label>
            {errors.privacyAccepted && <p className="text-xs text-destructive">{errors.privacyAccepted.message}</p>}
          </div>

          <button type="submit" disabled={loading || !termsAccepted || !privacyAccepted} className="w-full btn-primary py-3.5 text-base mt-2 disabled:opacity-50">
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
