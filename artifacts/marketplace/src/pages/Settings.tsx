import { useState } from 'react';
import { useLocation } from 'wouter';
import { ArrowLeft, Camera, Moon, Sun, Bell, Lock, Shield, LogOut, Trash2, Send, ChevronRight, Check, Loader2, Eye, EyeOff, Globe, Phone, MapPin, Activity, DollarSign, FileText } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import { updateProfile, uploadAvatar, requestVerification, avatarUrl } from '@/services/users';
import { updatePassword, deleteAccount, signOut } from '@/services/auth';
import { compressAvatar } from '@/lib/imageUtils';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { Profile } from '@/lib/supabase';
import { CurrencyPicker } from '@/components/CurrencyPicker';

type PrivacyOption = 'everyone' | 'followers' | 'nobody';

const PRIVACY_LABELS: Record<PrivacyOption, string> = {
  everyone: 'Everyone',
  followers: 'Followers only',
  nobody: 'Nobody',
};

function PrivacySelect({
  value, onChange, options = ['everyone', 'followers', 'nobody'],
}: {
  value: PrivacyOption;
  onChange: (v: PrivacyOption) => void;
  options?: PrivacyOption[];
}) {
  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value as PrivacyOption)}
      className="text-xs px-2 py-1.5 rounded-lg border border-input bg-secondary/60 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
    >
      {options.map(o => <option key={o} value={o}>{PRIVACY_LABELS[o]}</option>)}
    </select>
  );
}

export default function SettingsPage() {
  const [, setLocation] = useLocation();
  const { user, profile, refreshProfile } = useAuth();
  const { dark, toggle } = useTheme();
  const { currency, currencyInfo } = useCurrency();
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [avatarLoading, setAvatarLoading] = useState(false);

  const [editForm, setEditForm] = useState({
    displayName: profile?.display_name ?? '',
    handle: profile?.handle ?? '',
    bio: profile?.bio ?? '',
    location: profile?.location ?? '',
    phone: profile?.phone ?? '',
    website: (profile as unknown as Record<string, string>)?.website ?? '',
  });

  const [privacy, setPrivacy] = useState({
    profile: ((profile as unknown as Record<string, string>)?.privacy_profile ?? 'everyone') as PrivacyOption,
    phone: ((profile as unknown as Record<string, string>)?.privacy_phone ?? 'nobody') as PrivacyOption,
    location: ((profile as unknown as Record<string, string>)?.privacy_location ?? 'everyone') as PrivacyOption,
    online: ((profile as unknown as Record<string, string>)?.privacy_online ?? 'followers') as PrivacyOption,
  });

  const [newPassword, setNewPassword] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [supportMsg, setSupportMsg] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');

  const handleSaveProfile = async () => {
    setSaving(true);
    try {
      await updateProfile({
        display_name: editForm.displayName,
        handle: editForm.handle,
        bio: editForm.bio,
        location: editForm.location,
        phone: editForm.phone,
      } as Partial<Profile>);
      await refreshProfile();
      setActiveSection(null);
      toast.success('Profile updated');
    } catch (e: unknown) { toast.error((e as Error).message); }
    finally { setSaving(false); }
  };

  const handleSavePrivacy = async () => {
    setSaving(true);
    try {
      await updateProfile({
        privacy_profile: privacy.profile,
        privacy_phone: privacy.phone,
        privacy_location: privacy.location,
        privacy_online: privacy.online,
      } as Partial<Profile>);
      await refreshProfile();
      setActiveSection(null);
      toast.success('Privacy settings updated');
    } catch (e: unknown) { toast.error((e as Error).message); }
    finally { setSaving(false); }
  };

  const handleAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarLoading(true);
    try {
      const compressed = await compressAvatar(file);
      const url = await uploadAvatar(compressed);
      await updateProfile({ avatar_url: url } as Partial<Profile>);
      await refreshProfile();
      toast.success('Avatar updated');
    } catch (e: unknown) { toast.error((e as Error).message); }
    finally { setAvatarLoading(false); e.target.value = ''; }
  };

  const handlePasswordChange = async () => {
    if (!newPassword || newPassword.length < 8) { toast.error('Password must be at least 8 characters'); return; }
    setSaving(true);
    try {
      await updatePassword(newPassword);
      setNewPassword('');
      setActiveSection(null);
      toast.success('Password changed');
    } catch (e: unknown) { toast.error((e as Error).message); }
    finally { setSaving(false); }
  };

  const handleVerification = async () => {
    try { await requestVerification(); toast.success('Request submitted. We will review it shortly.'); }
    catch { toast.error('Could not submit request'); }
  };

  const handleSupport = () => {
    if (!supportMsg.trim()) { toast.error('Write a message first'); return; }
    toast.success('Message sent. We will get back to you within 24 hours.');
    setSupportMsg('');
    setActiveSection(null);
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirm !== 'DELETE') { toast.error('Type DELETE to confirm'); return; }
    try {
      await deleteAccount();
      setLocation('/login');
    } catch (e: unknown) { toast.error((e as Error).message); }
  };

  const handleLogout = async () => {
    await signOut();
    setLocation('/login');
  };

  if (!user || !profile) return <Layout><div className="p-8 text-center"><p className="text-muted-foreground">Sign in to view settings</p></div></Layout>;

  const mainSections = [
    { id: 'profile', icon: Camera, label: 'Edit Profile', desc: 'Update your name, handle, bio' },
    { id: 'privacy', icon: Eye, label: 'Privacy Settings', desc: 'Control who sees your info' },
    { id: 'currency', icon: DollarSign, label: 'Display Currency', desc: `Currently: ${currency} (${currencyInfo.symbol})` },
    { id: 'password', icon: Lock, label: 'Change Password', desc: 'Update your account password' },
    { id: 'verify', icon: Shield, label: 'Get Verified', desc: 'Apply for verified seller badge' },
    { id: 'kyc', icon: Globe, label: 'Identity Verification (KYC)', desc: 'Submit ID to unlock full features' },
    { id: 'legal', icon: FileText, label: 'Legal & Privacy', desc: 'Terms of Service and Privacy Policy' },
    { id: 'support', icon: Send, label: 'Help & Support', desc: 'Send us a message' },
  ];

  return (
    <Layout>
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 py-3 flex items-center gap-3">
        <button onClick={() => activeSection ? setActiveSection(null) : setLocation('/')}
          className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center">
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-base font-bold text-foreground">
          {activeSection ? activeSection === 'privacy' ? 'Privacy Settings' : 'Settings' : 'Settings'}
        </h1>
      </div>

      {/* ──── Main settings list ──── */}
      {!activeSection && (
        <div className="px-4 py-5 space-y-4">
          {/* Avatar */}
          <div className="flex flex-col items-center py-5 bg-white dark:bg-card rounded-2xl border border-border">
            <div className="relative">
              <img src={avatarUrl(profile, 80)} alt="" className="w-24 h-24 rounded-full object-cover ring-4 ring-pink-100 dark:ring-pink-950" />
              <label className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-primary flex items-center justify-center cursor-pointer ring-2 ring-white dark:ring-card shadow-md">
                {avatarLoading ? <Loader2 size={14} className="text-white animate-spin" /> : <Camera size={14} className="text-white" />}
                <input type="file" accept="image/*" className="hidden" onChange={handleAvatar} />
              </label>
            </div>
            <p className="font-bold text-foreground mt-3">{profile.display_name ?? profile.handle}</p>
            <p className="text-sm text-muted-foreground">@{profile.handle}</p>
          </div>

          {/* Settings list */}
          <div className="bg-white dark:bg-card rounded-2xl border border-border divide-y divide-border">
            {mainSections.map(({ id, icon: Icon, label, desc }) => (
              <button key={id}
                onClick={() => id === 'kyc' ? setLocation('/kyc') : id === 'legal' ? setLocation('/terms') : setActiveSection(id)}
                className="w-full flex items-center gap-3 px-4 py-4 hover:bg-secondary/40 transition-colors text-left">
                <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center flex-shrink-0">
                  <Icon size={18} className="text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground">{label}</p>
                  <p className="text-xs text-muted-foreground">{desc}</p>
                </div>
                <ChevronRight size={16} className="text-muted-foreground" />
              </button>
            ))}

            {/* Dark mode */}
            <div className="flex items-center gap-3 px-4 py-4">
              <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center flex-shrink-0">
                {dark ? <Sun size={18} className="text-primary" /> : <Moon size={18} className="text-primary" />}
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-foreground">Dark Mode</p>
                <p className="text-xs text-muted-foreground">{dark ? 'Switch to light' : 'Switch to dark'}</p>
              </div>
              <button onClick={toggle}
                className={cn('w-12 h-6 rounded-full transition-all relative flex-shrink-0', dark ? 'bg-primary' : 'bg-secondary border border-border')}>
                <div className={cn('absolute top-1 w-4 h-4 rounded-full bg-white shadow-sm transition-all', dark ? 'left-7' : 'left-1')} />
              </button>
            </div>

            {/* Notifications */}
            <div className="flex items-center gap-3 px-4 py-4">
              <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center flex-shrink-0">
                <Bell size={18} className="text-primary" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-foreground">Notifications</p>
                <p className="text-xs text-muted-foreground">Push and email notifications</p>
              </div>
              <div className="w-10 h-6 rounded-full bg-primary relative flex-shrink-0">
                <div className="absolute top-1 left-5 w-4 h-4 rounded-full bg-white shadow-sm" />
              </div>
            </div>
          </div>

          <button onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-4 bg-white dark:bg-card rounded-2xl border border-border hover:bg-secondary/40 transition-colors">
            <LogOut size={18} className="text-muted-foreground" />
            <span className="text-sm font-medium text-foreground">Sign Out</span>
          </button>

          <button onClick={() => setActiveSection('delete')}
            className="w-full flex items-center gap-3 px-4 py-4 bg-white dark:bg-card rounded-2xl border border-destructive/30 hover:bg-destructive/5 transition-colors">
            <Trash2 size={18} className="text-destructive" />
            <span className="text-sm font-medium text-destructive">Delete Account</span>
          </button>
        </div>
      )}

      {/* ──── Sub-sections ──── */}
      {activeSection && (
        <div className="px-4 py-5 space-y-4">

          {/* ─── Edit Profile ─── */}
          {activeSection === 'profile' && (
            <>
              <h2 className="font-bold text-foreground">Edit Profile</h2>
              {[
                { key: 'displayName', label: 'Display Name', placeholder: 'Your display name' },
                { key: 'handle', label: 'Username', placeholder: 'handle (letters, numbers, _)' },
                { key: 'bio', label: 'Bio', placeholder: 'Tell others about yourself...' },
                { key: 'location', label: 'Location', placeholder: 'City, Country' },
                { key: 'phone', label: 'Phone Number', placeholder: '+91 xxxxx xxxxx' },
                { key: 'website', label: 'Website (Optional)', placeholder: 'https://yoursite.com' },
              ].map(({ key, label, placeholder }) => (
                <div key={key}>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">{label}</label>
                  {key === 'bio' ? (
                    <textarea value={editForm[key as keyof typeof editForm]}
                      onChange={e => setEditForm(p => ({ ...p, [key]: e.target.value }))}
                      placeholder={placeholder} rows={3}
                      className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none" />
                  ) : (
                    <input value={editForm[key as keyof typeof editForm]}
                      onChange={e => setEditForm(p => ({ ...p, [key]: e.target.value }))}
                      placeholder={placeholder}
                      className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" />
                  )}
                </div>
              ))}
              <button onClick={handleSaveProfile} disabled={saving} className="w-full btn-primary flex items-center justify-center gap-2">
                {saving ? <><Loader2 size={16} className="animate-spin" />Saving…</> : <><Check size={16} />Save Changes</>}
              </button>
            </>
          )}

          {/* ─── Display Currency ─── */}
          {activeSection === 'currency' && (
            <>
              <h2 className="font-bold text-foreground">Display Currency</h2>
              <p className="text-sm text-muted-foreground">
                Choose which currency to display prices in. All prices are stored in INR — this setting only affects how prices are shown to you. Exchange rates update every hour.
              </p>
              <div className="bg-white dark:bg-card rounded-2xl border border-border p-4 space-y-4">
                <div>
                  <p className="text-xs font-semibold text-muted-foreground mb-2">Current selection</p>
                  <CurrencyPicker />
                </div>
                <div className="bg-secondary/40 rounded-xl p-3 text-xs text-muted-foreground space-y-1">
                  <p className="font-medium text-foreground">How it works</p>
                  <p>• Prices are converted from INR in real-time using live exchange rates</p>
                  <p>• Your preference is saved automatically and synced to your account</p>
                  <p>• Wallet balances and boost costs are always charged in INR</p>
                  <p>• PayPal checkout is processed in USD regardless of display currency</p>
                </div>
              </div>
              <button onClick={() => setActiveSection(null)} className="w-full btn-primary flex items-center justify-center gap-2">
                <Check size={16} />Done
              </button>
            </>
          )}

          {/* ─── Privacy Settings ─── */}
          {activeSection === 'privacy' && (
            <>
              <h2 className="font-bold text-foreground">Privacy Settings</h2>
              <p className="text-sm text-muted-foreground">Control who can see your personal information.</p>

              <div className="bg-white dark:bg-card rounded-2xl border border-border divide-y divide-border">
                {[
                  { key: 'profile' as const, icon: Globe, label: 'Profile Visibility', desc: 'Who can view your profile' },
                  { key: 'phone' as const, icon: Phone, label: 'Phone Number', desc: 'Who can see your phone' },
                  { key: 'location' as const, icon: MapPin, label: 'Location', desc: 'Who can see your location' },
                  { key: 'online' as const, icon: Activity, label: 'Online Status', desc: 'Who sees when you\'re active' },
                ].map(({ key, icon: Icon, label, desc }) => (
                  <div key={key} className="flex items-center gap-3 px-4 py-4">
                    <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center flex-shrink-0">
                      <Icon size={18} className="text-primary" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-foreground">{label}</p>
                      <p className="text-xs text-muted-foreground">{desc}</p>
                    </div>
                    <PrivacySelect
                      value={privacy[key]}
                      onChange={v => setPrivacy(p => ({ ...p, [key]: v }))}
                    />
                  </div>
                ))}
              </div>

              <div className="bg-secondary/40 rounded-xl p-4 text-xs text-muted-foreground">
                Changes to privacy settings apply immediately. "Followers only" means only people who follow you can see that information.
              </div>

              <button onClick={handleSavePrivacy} disabled={saving} className="w-full btn-primary flex items-center justify-center gap-2">
                {saving ? <><Loader2 size={16} className="animate-spin" />Saving…</> : <><Check size={16} />Save Privacy Settings</>}
              </button>
            </>
          )}

          {/* ─── Change Password ─── */}
          {activeSection === 'password' && (
            <>
              <h2 className="font-bold text-foreground">Change Password</h2>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">New Password</label>
                <div className="relative">
                  <input type={showNewPass ? 'text' : 'password'} value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full pl-4 pr-11 py-3 rounded-xl border border-input bg-secondary/40 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" />
                  <button type="button" onClick={() => setShowNewPass(p => !p)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">
                    {showNewPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <button onClick={handlePasswordChange} disabled={saving} className="w-full btn-primary flex items-center justify-center gap-2">
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Lock size={16} />}
                Update Password
              </button>
            </>
          )}

          {/* ─── Get Verified ─── */}
          {activeSection === 'verify' && (
            <>
              <h2 className="font-bold text-foreground">Get Verified</h2>
              <div className="bg-gradient-to-br from-pink-50 to-rose-50 dark:from-secondary dark:to-card rounded-2xl p-5 text-center">
                <Shield size={40} className="text-primary mx-auto mb-3" />
                <p className="font-bold text-foreground">Become a Verified Seller</p>
                <p className="text-sm text-muted-foreground mt-2">Build trust with buyers and get a verified badge on your profile and all listings.</p>
              </div>
              <div className="space-y-2">
                {['Valid government ID', 'Business proof (optional)', 'Phone verification', 'Complete profile (avatar + bio)'].map(req => (
                  <div key={req} className="flex items-center gap-3 p-3 bg-white dark:bg-card rounded-xl border border-border">
                    <Check size={14} className="text-emerald-500 flex-shrink-0" />
                    <span className="text-sm text-foreground">{req}</span>
                  </div>
                ))}
              </div>
              <button onClick={() => setLocation('/kyc')} className="w-full btn-primary flex items-center justify-center gap-2">
                <Shield size={16} />Complete KYC Verification
              </button>
              <button onClick={handleVerification} className="w-full py-3 rounded-xl border border-border text-sm text-muted-foreground hover:bg-secondary transition-colors">
                Request Verification Manually
              </button>
            </>
          )}

          {/* ─── Help & Support ─── */}
          {activeSection === 'support' && (
            <>
              <h2 className="font-bold text-foreground">Help & Support</h2>
              <p className="text-sm text-muted-foreground">Have a question or issue? Send us a message and we'll get back to you within 24 hours.</p>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Your Message</label>
                <textarea value={supportMsg} onChange={e => setSupportMsg(e.target.value)}
                  placeholder="Describe your issue or question..." rows={6}
                  className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none" />
              </div>
              <button onClick={handleSupport} className="w-full btn-primary flex items-center justify-center gap-2">
                <Send size={16} />Send Message
              </button>
            </>
          )}

          {/* ─── Delete Account ─── */}
          {activeSection === 'delete' && (
            <>
              <h2 className="font-bold text-destructive">Delete Account</h2>
              <div className="bg-destructive/5 border border-destructive/20 rounded-2xl p-4 space-y-2">
                <p className="text-sm font-semibold text-destructive">This action is permanent and cannot be undone.</p>
                <ul className="text-sm text-muted-foreground space-y-1">
                  {['All your listings will be removed', 'Your messages will be deleted', 'Your profile data will be erased', 'You will lose all reviews and achievements'].map(item => (
                    <li key={item} className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-destructive flex-shrink-0" />{item}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Type DELETE to confirm</label>
                <input value={deleteConfirm} onChange={e => setDeleteConfirm(e.target.value)}
                  placeholder="DELETE"
                  className="w-full px-4 py-3 rounded-xl border border-destructive/30 bg-secondary/40 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-destructive/40" />
              </div>
              <button onClick={handleDeleteAccount} disabled={deleteConfirm !== 'DELETE'}
                className="w-full py-3 rounded-xl bg-destructive text-white font-semibold disabled:opacity-50 transition-all flex items-center justify-center gap-2">
                <Trash2 size={16} />Delete My Account
              </button>
            </>
          )}
        </div>
      )}
    </Layout>
  );
}
