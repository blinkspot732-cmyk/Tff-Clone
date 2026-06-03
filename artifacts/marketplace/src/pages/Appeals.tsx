import { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { ArrowLeft, Shield, AlertTriangle, CheckCircle2, XCircle, Clock, Loader2, Send, ChevronRight, Users, Brain, ThumbsUp, ThumbsDown } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { getMyLatestAppeal, submitAppeal, getAdminMessages, markAdminMessageRead, getAllAppeals, adminReviewAppeal, type Appeal } from '@/services/appeals';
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

type AdminAppeal = Appeal & {
  profiles?: { handle: string; display_name: string; status: string; suspension_reason?: string };
};

export default function AppealsPage() {
  const [, setLocation] = useLocation();
  const { user, profile } = useAuth();
  const [appeal, setAppeal] = useState<Appeal | null>(null);
  const [adminMessages, setAdminMessages] = useState<{ id: string; subject: string; body: string; read_at: string | null; created_at: string }[]>([]);
  const [appealText, setAppealText] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Admin state
  const [adminAppeals, setAdminAppeals] = useState<AdminAppeal[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminTab, setAdminTab] = useState<'pending' | 'all'>('pending');
  const [reviewModal, setReviewModal] = useState<AdminAppeal | null>(null);
  const [decision, setDecision] = useState<'approved' | 'rejected'>('approved');
  const [reviewReason, setReviewReason] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [activeView, setActiveView] = useState<'user' | 'admin'>('user');

  useEffect(() => {
    if (!user) { setLocation('/login'); return; }
    Promise.all([getMyLatestAppeal(), getAdminMessages()]).then(([a, msgs]) => {
      setAppeal(a);
      setAdminMessages(msgs);
      setLoading(false);
    });
  }, [user]);

  useEffect(() => {
    if (!profile?.is_admin || activeView !== 'admin') return;
    setAdminLoading(true);
    getAllAppeals(adminTab === 'pending' ? 'pending' : undefined).then(data => {
      setAdminAppeals(data);
      setAdminLoading(false);
    });
  }, [profile?.is_admin, activeView, adminTab]);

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

  const openReviewModal = (appeal: AdminAppeal, dec: 'approved' | 'rejected') => {
    setReviewModal(appeal);
    setDecision(dec);
    setReviewReason('');
  };

  const submitAdminReview = async () => {
    if (!reviewModal) return;
    if (reviewReason.trim().length < 10) { toast.error('Provide at least 10 characters for the reason'); return; }
    setReviewing(true);
    try {
      await adminReviewAppeal(reviewModal.id, decision, reviewReason.trim());
      toast.success(`Appeal ${decision === 'approved' ? 'approved' : 'rejected'} and user notified.`);
      setReviewModal(null);
      // Refresh admin appeals
      const updated = await getAllAppeals(adminTab === 'pending' ? 'pending' : undefined);
      setAdminAppeals(updated);
    } catch (e: unknown) {
      toast.error((e as Error).message || 'Could not submit review');
    } finally {
      setReviewing(false);
    }
  };

  if (!user) return null;

  return (
    <Layout>
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 py-3 flex items-center gap-3">
        <button onClick={() => setLocation('/profile')} className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center">
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-base font-bold text-foreground flex-1">Account & Appeals</h1>
        {profile?.is_admin && (
          <div className="flex gap-1 bg-secondary rounded-xl p-1">
            <button onClick={() => setActiveView('user')}
              className={cn('px-3 py-1 rounded-lg text-xs font-semibold transition-all', activeView === 'user' ? 'bg-background shadow text-foreground' : 'text-muted-foreground')}>
              My Account
            </button>
            <button onClick={() => setActiveView('admin')}
              className={cn('px-3 py-1 rounded-lg text-xs font-semibold transition-all flex items-center gap-1', activeView === 'admin' ? 'bg-background shadow text-foreground' : 'text-muted-foreground')}>
              <Users size={11} />Admin
            </button>
          </div>
        )}
      </div>

      {/* ─── ADMIN VIEW ─── */}
      {activeView === 'admin' && profile?.is_admin && (
        <div className="px-4 py-4 space-y-4">
          <div className="flex gap-2">
            {(['pending', 'all'] as const).map(t => (
              <button key={t} onClick={() => setAdminTab(t)}
                className={cn('px-4 py-2 rounded-xl text-sm font-semibold border-2 transition-all',
                  adminTab === t ? 'border-primary bg-primary text-white' : 'border-border text-muted-foreground')}>
                {t === 'pending' ? 'Pending' : 'All Appeals'}
              </button>
            ))}
          </div>

          {adminLoading ? (
            <div className="flex justify-center py-10"><Loader2 className="animate-spin text-primary" size={24} /></div>
          ) : adminAppeals.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm">No {adminTab === 'pending' ? 'pending' : ''} appeals</div>
          ) : (
            <div className="space-y-3">
              {adminAppeals.map(a => {
                const cfg = STATUS_CONFIG[a.status];
                const StatusIcon = cfg.icon;
                return (
                  <div key={a.id} className="bg-white dark:bg-card rounded-2xl border border-border p-4 space-y-3">
                    {/* User info */}
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-foreground text-sm">
                          @{a.profiles?.handle ?? a.user_id.slice(0, 8)}
                          {a.profiles?.display_name && <span className="text-muted-foreground font-normal"> · {a.profiles.display_name}</span>}
                        </p>
                        {a.suspension_reason && (
                          <p className="text-xs text-red-600 mt-0.5">Suspended: {a.suspension_reason}</p>
                        )}
                        <p className="text-xs text-muted-foreground">{format(new Date(a.created_at), 'MMM d, yyyy · h:mm a')}</p>
                      </div>
                      <span className={cn('text-xs font-semibold px-2.5 py-1 rounded-full border flex items-center gap-1', cfg.color)}>
                        <StatusIcon size={10} />{cfg.label}
                      </span>
                    </div>

                    {/* Appeal text */}
                    <div className="bg-secondary/40 rounded-xl p-3">
                      <p className="text-xs font-semibold text-muted-foreground mb-1">Appeal</p>
                      <p className="text-sm text-foreground leading-relaxed">{a.appeal_text}</p>
                    </div>

                    {/* AI analysis */}
                    {a.ai_reasoning && (
                      <div className="bg-blue-50 dark:bg-blue-950 rounded-xl p-3 border border-blue-100 dark:border-blue-800">
                        <p className="text-xs font-semibold text-blue-700 dark:text-blue-300 mb-1 flex items-center gap-1">
                          <Brain size={11} />Groq AI Analysis
                        </p>
                        <p className="text-xs text-blue-700 dark:text-blue-300 leading-relaxed">{a.ai_reasoning}</p>
                        {a.ai_verdict && (
                          <span className={cn('inline-block mt-2 text-xs font-bold px-2 py-0.5 rounded-full',
                            a.ai_verdict === 'approve' ? 'bg-emerald-100 text-emerald-700' :
                            a.ai_verdict === 'reject' ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-700')}>
                            AI verdict: {a.ai_verdict}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Admin response if already reviewed */}
                    {a.admin_response && (
                      <div className="bg-secondary rounded-xl p-3">
                        <p className="text-xs font-semibold text-foreground mb-1">Admin Response</p>
                        <p className="text-xs text-muted-foreground">{a.admin_response}</p>
                      </div>
                    )}

                    {/* Action buttons (only for pending/ai_reviewed) */}
                    {(a.status === 'pending' || a.status === 'ai_reviewed') && (
                      <div className="flex gap-2">
                        <button onClick={() => openReviewModal(a, 'approved')}
                          className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-1.5">
                          <ThumbsUp size={14} />Approve
                        </button>
                        <button onClick={() => openReviewModal(a, 'rejected')}
                          className="flex-1 py-2.5 rounded-xl bg-red-500 text-white text-sm font-semibold flex items-center justify-center gap-1.5">
                          <ThumbsDown size={14} />Reject
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── USER VIEW ─── */}
      {activeView === 'user' && (
        <>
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
                    Explain why you believe this action was a mistake. Our AI reviews each appeal against your profile history, violation type, and context.
                  </p>
                  <div className="relative">
                    <textarea value={appealText} onChange={e => setAppealText(e.target.value)}
                      placeholder="Describe your situation clearly. Include any context that shows this was a mistake..."
                      rows={6} maxLength={2000}
                      className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none" />
                    <span className="absolute bottom-3 right-3 text-xs text-muted-foreground">{appealText.length}/2000</span>
                  </div>
                  <button onClick={handleSubmit} disabled={submitting || appealText.trim().length < 20}
                    className="w-full mt-3 py-3.5 rounded-xl bg-primary text-white text-sm font-semibold disabled:opacity-60 flex items-center justify-center gap-2">
                    {submitting ? <><Loader2 size={14} className="animate-spin" />Submitting...</> : <><Send size={14} />Submit Appeal</>}
                  </button>
                </section>
              )}

              {submitted && (
                <div className="text-center py-6">
                  <CheckCircle2 size={48} className="text-emerald-500 mx-auto mb-3" />
                  <h3 className="font-bold text-foreground">Appeal Submitted</h3>
                  <p className="text-sm text-muted-foreground mt-1">Groq AI is reviewing your appeal against your profile history. You'll be notified of the outcome.</p>
                </div>
              )}

              <div className="bg-secondary/40 rounded-2xl p-4 space-y-3">
                <h3 className="font-semibold text-foreground text-sm">How Appeals Work</h3>
                {[
                  'Submit your appeal with clear context',
                  'Groq AI reviews appeal against your profile history and violation',
                  'If AI approves, your account is reinstated immediately',
                  'If flagged, an admin reviews with full context within 24-48 hours',
                  'Each appeal is independent — history does not carry over penalties',
                ].map((step, i) => (
                  <div key={i} className="flex items-start gap-2.5 text-xs text-muted-foreground">
                    <div className="w-4 h-4 rounded-full bg-primary/20 text-primary flex items-center justify-center flex-shrink-0 font-bold text-[10px]">{i + 1}</div>
                    <span>{step}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* ─── ADMIN REVIEW MODAL ─── */}
      {reviewModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm px-4 pb-4">
          <div className="w-full max-w-lg bg-background rounded-3xl border border-border p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-foreground text-base">
                {decision === 'approved' ? '✅ Approve Appeal' : '❌ Reject Appeal'}
              </h2>
              <button onClick={() => setReviewModal(null)} className="text-muted-foreground text-sm">Cancel</button>
            </div>

            {/* Toggle decision */}
            <div className="flex gap-2">
              <button onClick={() => setDecision('approved')}
                className={cn('flex-1 py-2.5 rounded-xl text-sm font-semibold border-2 transition-all',
                  decision === 'approved' ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-border text-muted-foreground')}>
                Approve — Reinstate Account
              </button>
              <button onClick={() => setDecision('rejected')}
                className={cn('flex-1 py-2.5 rounded-xl text-sm font-semibold border-2 transition-all',
                  decision === 'rejected' ? 'border-red-500 bg-red-50 text-red-700' : 'border-border text-muted-foreground')}>
                Reject — Keep Suspended
              </button>
            </div>

            {/* User context */}
            <div className="bg-secondary/40 rounded-xl p-3 text-xs space-y-1">
              <p><span className="font-semibold">User:</span> @{reviewModal.profiles?.handle} · {reviewModal.profiles?.status}</p>
              {reviewModal.suspension_reason && <p><span className="font-semibold">Suspension reason:</span> {reviewModal.suspension_reason}</p>}
            </div>

            {/* Appeal + AI analysis summary */}
            <div className="bg-secondary/40 rounded-xl p-3 text-xs">
              <p className="font-semibold mb-1">Appeal text:</p>
              <p className="text-muted-foreground leading-relaxed line-clamp-4">{reviewModal.appeal_text}</p>
            </div>
            {reviewModal.ai_reasoning && (
              <div className="bg-blue-50 dark:bg-blue-950 rounded-xl p-3 border border-blue-200 text-xs">
                <p className="font-semibold text-blue-700 dark:text-blue-300 mb-1 flex items-center gap-1"><Brain size={11} />Groq AI says:</p>
                <p className="text-blue-700 dark:text-blue-300 leading-relaxed">{reviewModal.ai_reasoning}</p>
              </div>
            )}

            {/* Admin reason */}
            <div>
              <label className="text-xs font-semibold text-foreground mb-1.5 block">
                {decision === 'approved' ? 'Reason for approval (sent to user)' : 'Reason for rejection (sent to user)'}
              </label>
              <textarea value={reviewReason} onChange={e => setReviewReason(e.target.value)}
                placeholder={decision === 'approved'
                  ? 'e.g. After reviewing your appeal and profile, we believe this was an error. Your account has been reinstated.'
                  : 'e.g. Your appeal did not provide sufficient evidence. The violation stands. You may appeal again in 7 days.'}
                rows={4} maxLength={1000}
                className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none" />
              <p className="text-xs text-muted-foreground mt-1">{reviewReason.length}/1000 · Min 10 characters</p>
            </div>

            <button onClick={submitAdminReview} disabled={reviewing || reviewReason.trim().length < 10}
              className={cn('w-full py-3.5 rounded-xl text-white text-sm font-semibold disabled:opacity-60 flex items-center justify-center gap-2',
                decision === 'approved' ? 'bg-emerald-500' : 'bg-red-500')}>
              {reviewing ? <><Loader2 size={14} className="animate-spin" />Submitting...</> :
                decision === 'approved' ? <><ThumbsUp size={14} />Approve & Reinstate</> : <><ThumbsDown size={14} />Reject Appeal</>}
            </button>
          </div>
        </div>
      )}
    </Layout>
  );
}
