import { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { ArrowLeft, Shield, AlertTriangle, CheckCircle2, XCircle, Clock, Loader2, Send, ChevronRight } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { getMyLatestAppeal, submitAppeal, getAdminMessages, markAdminMessageRead, type Appeal } from '@/services/appeals';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { format } from 'date-fns';

const STATUS_CONFIG = {
  pending: { label: 'Under Review', color: 'text-amber-600 bg-amber-50 border-amber-200', icon: Clock },
  ai_reviewed: { label: 'AI Reviewed', color: 'text-blue-600 bg-blue-50 border-blue-200', icon: Shield },
  approved: { label: 'Approved', color: 'text-emerald-600 bg-emerald-50 border-emerald-200', icon: CheckCircle2 },
  rejected: { label: 'Rejected', color: 'text-red-600 bg-red-50 border-red-200', icon: XCircle },
};

export default function AppealsPage() {
  const [, setLocation] = useLocation();
  const { user, profile, refreshProfile } = useAuth();
  const [appeal, setAppeal] = useState<Appeal | null>(null);
  const [adminMessages, setAdminMessages] = useState<{ id: string; subject: string; body: string; read_at: string | null; created_at: string }[]>([]);
  const [appealText, setAppealText] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!user) { setLocation('/login'); return; }
    Promise.all([getMyLatestAppeal(), getAdminMessages()]).then(([a, msgs]) => {
      setAppeal(a);
      setAdminMessages(msgs);
      setLoading(false);
    });
  }, [user]);

  const handleSubmit = async () => {
    if (appealText.trim().length < 20) { toast.error('Please provide at least 20 characters'); return; }
    setSubmitting(true);
    try {
      const newAppeal = await submitAppeal(appealText.trim());
      setAppeal(newAppeal);
      setAppealText('');
      setSubmitted(true);
      toast.success('Appeal submitted. Our AI will review it shortly.');
    } catch (e: unknown) {
      toast.error((e as Error).message || 'Could not submit appeal');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    await markAdminMessageRead(id);
    setAdminMessages(msgs => msgs.map(m => m.id === id ? { ...m, read_at: new Date().toISOString() } : m));
  };

  if (!user) return null;

  return (
    <Layout>
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 py-3 flex items-center gap-3">
        <button onClick={() => setLocation('/profile')} className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center">
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-base font-bold text-foreground flex-1">Account & Appeals</h1>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="animate-spin text-primary" size={32} /></div>
      ) : (
        <div className="px-4 py-4 space-y-5">
          {/* Account Status */}
          <div className={cn('rounded-2xl p-4 border-2',
            profile?.status === 'suspended' ? 'bg-red-50 dark:bg-red-950 border-red-200' :
            profile?.status === 'active' ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-200' :
            'bg-secondary border-border')}>
            <div className="flex items-center gap-3">
              {profile?.status === 'suspended' ?
                <AlertTriangle size={24} className="text-red-500 flex-shrink-0" /> :
                <CheckCircle2 size={24} className="text-emerald-500 flex-shrink-0" />
              }
              <div>
                <p className="font-bold text-foreground">
                  {profile?.status === 'suspended' ? 'Account Suspended' : 'Account Active'}
                </p>
                {profile?.status === 'suspended' && profile?.suspension_reason && (
                  <p className="text-sm text-muted-foreground mt-0.5">Reason: {profile.suspension_reason}</p>
                )}
              </div>
            </div>
          </div>

          {/* Admin messages */}
          {adminMessages.length > 0 && (
            <section>
              <h3 className="font-bold text-foreground mb-3">Messages from Admin</h3>
              <div className="space-y-2">
                {adminMessages.map(msg => (
                  <div key={msg.id} className={cn('rounded-2xl border p-4 cursor-pointer', !msg.read_at ? 'border-primary/30 bg-primary/5' : 'border-border bg-white dark:bg-card')}
                    onClick={() => !msg.read_at && handleMarkRead(msg.id)}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1">
                        <p className={cn('text-sm font-semibold text-foreground', !msg.read_at && 'text-primary')}>{msg.subject}</p>
                        <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{msg.body}</p>
                        <p className="text-xs text-muted-foreground mt-2">{format(new Date(msg.created_at), 'MMM d, yyyy · h:mm a')}</p>
                      </div>
                      {!msg.read_at && <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0 mt-1" />}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Latest Appeal */}
          {appeal && (
            <section>
              <h3 className="font-bold text-foreground mb-3">Latest Appeal</h3>
              <div className="bg-white dark:bg-card rounded-2xl border border-border p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">{format(new Date(appeal.created_at), 'MMM d, yyyy')}</span>
                  {(() => {
                    const cfg = STATUS_CONFIG[appeal.status];
                    const StatusIcon = cfg.icon;
                    return (
                      <span className={cn('text-xs font-semibold px-2.5 py-1 rounded-full border flex items-center gap-1', cfg.color)}>
                        <StatusIcon size={10} />{cfg.label}
                      </span>
                    );
                  })()}
                </div>
                <p className="text-sm text-foreground leading-relaxed">{appeal.appeal_text}</p>
                {appeal.ai_reasoning && (
                  <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950 border border-blue-100 dark:border-blue-800">
                    <p className="text-xs font-semibold text-blue-700 dark:text-blue-300 mb-1 flex items-center gap-1">
                      <Shield size={11} />AI Review
                    </p>
                    <p className="text-xs text-blue-700 dark:text-blue-300 leading-relaxed">{appeal.ai_reasoning}</p>
                  </div>
                )}
                {appeal.admin_response && (
                  <div className="p-3 rounded-xl bg-secondary">
                    <p className="text-xs font-semibold text-foreground mb-1">Admin Response</p>
                    <p className="text-sm text-muted-foreground leading-relaxed">{appeal.admin_response}</p>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* New Appeal Form */}
          {(profile?.status === 'suspended' || !appeal || appeal.status === 'rejected') && !submitted && (
            <section>
              <h3 className="font-bold text-foreground mb-2">
                {appeal && appeal.status === 'rejected' ? 'Submit New Appeal' : 'Appeal Suspension'}
              </h3>
              <p className="text-sm text-muted-foreground mb-3">
                Explain why you believe this action was a mistake. Be clear and specific. Our AI will review your appeal first, and then an admin if needed.
              </p>
              <div className="relative">
                <textarea
                  value={appealText}
                  onChange={e => setAppealText(e.target.value)}
                  placeholder="Describe your situation clearly. Include any context that shows this was a mistake (e.g., the product was legitimate, the message was misunderstood, etc.)..."
                  rows={6}
                  maxLength={2000}
                  className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
                />
                <span className="absolute bottom-3 right-3 text-xs text-muted-foreground">{appealText.length}/2000</span>
              </div>
              <button
                onClick={handleSubmit}
                disabled={submitting || appealText.trim().length < 20}
                className="w-full mt-3 py-3.5 rounded-xl bg-primary text-white text-sm font-semibold disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {submitting ? <><Loader2 size={14} className="animate-spin" />Submitting...</> : <><Send size={14} />Submit Appeal</>}
              </button>
            </section>
          )}

          {submitted && (
            <div className="text-center py-6">
              <CheckCircle2 size={48} className="text-emerald-500 mx-auto mb-3" />
              <h3 className="font-bold text-foreground">Appeal Submitted</h3>
              <p className="text-sm text-muted-foreground mt-1">Our AI is reviewing your appeal. You'll be notified of the outcome.</p>
            </div>
          )}

          {/* Help */}
          <div className="bg-secondary/40 rounded-2xl p-4 space-y-3">
            <h3 className="font-semibold text-foreground text-sm">How Appeals Work</h3>
            {[
              'Submit your appeal with clear context',
              'Our AI reviews the appeal against the violation',
              'If AI approves, your account is reinstated immediately',
              'Otherwise, an admin reviews within 24-48 hours',
              'Each appeal is fresh — previous appeals don\'t affect new ones',
            ].map((step, i) => (
              <div key={i} className="flex items-start gap-2.5 text-xs text-muted-foreground">
                <div className="w-4 h-4 rounded-full bg-primary/20 text-primary flex items-center justify-center flex-shrink-0 font-bold text-[10px]">{i + 1}</div>
                <span>{step}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Layout>
  );
}
