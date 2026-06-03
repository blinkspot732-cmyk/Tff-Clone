import { useState, useRef, useCallback, useEffect } from 'react';
import { useLocation } from 'wouter';
import { ArrowLeft, Camera, Upload, Check, Loader2, Shield, AlertCircle, RefreshCw } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { useAuth } from '@/contexts/AuthContext';
import { uploadKYCDocument, submitKYC } from '@/services/users';
import { compressImage } from '@/lib/imageUtils';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const ID_TYPES = [
  { id: 'national_id', label: 'National ID Card' },
  { id: 'passport', label: 'Passport' },
  { id: 'driving_license', label: "Driver's License" },
  { id: 'voter_id', label: 'Voter ID' },
] as const;

type Step = 1 | 2 | 3 | 4;

const SELFIE_STEPS = [
  { msg: 'Center your face in the oval', duration: 1500 },
  { msg: 'Slowly turn your head LEFT', duration: 2000 },
  { msg: 'Slowly turn your head RIGHT', duration: 2000 },
  { msg: 'Look straight at the camera', duration: 1500 },
  { msg: 'Hold still...', duration: 1000 },
] as const;

export default function KYCPage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const [step, setStep] = useState<Step>(1);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    idType: 'national_id' as string,
    fullName: '',
    dateOfBirth: '',
    address: '',
  });

  const [idFront, setIdFront] = useState<{ preview: string; blob: Blob } | null>(null);
  const [idBack, setIdBack] = useState<{ preview: string; blob: Blob } | null>(null);
  const [selfie, setSelfie] = useState<{ preview: string; blob: Blob } | null>(null);

  // Selfie camera
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [selfieStep, setSelfieStep] = useState(0);
  const [selfieMsg, setSelfieMsg] = useState('');
  const [capturing, setCapturing] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => { stopCamera(); };
  }, []);

  const handleIdPhoto = async (file: File | undefined, kind: 'front' | 'back') => {
    if (!file) return;
    const blob = await compressImage(file);
    const preview = URL.createObjectURL(blob);
    if (kind === 'front') setIdFront({ preview, blob });
    else setIdBack({ preview, blob });
  };

  const startCamera = async () => {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
      setCameraActive(true);
      runSelfieGuidance();
    } catch {
      setCameraError('Camera access denied. Please allow camera access in your browser settings.');
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setCameraActive(false);
    setSelfieStep(0);
    setSelfieMsg('');
    setCapturing(false);
  };

  const runSelfieGuidance = () => {
    let i = 0;
    const next = () => {
      if (i >= SELFIE_STEPS.length) {
        captureSelfie();
        return;
      }
      setSelfieStep(i);
      setSelfieMsg(SELFIE_STEPS[i].msg);
      setTimeout(() => { i++; next(); }, SELFIE_STEPS[i].duration);
    };
    next();
  };

  const captureSelfie = () => {
    setCapturing(true);
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const preview = URL.createObjectURL(blob);
      setSelfie({ preview, blob });
      stopCamera();
    }, 'image/webp', 0.85);
  };

  const handleSubmit = async () => {
    if (!user) return;
    if (!idFront || !idBack || !selfie) {
      toast.error('Complete all steps before submitting');
      return;
    }
    if (!form.fullName || !form.dateOfBirth) {
      toast.error('Fill in your personal details');
      return;
    }
    setSubmitting(true);
    try {
      const [idFrontUrl, idBackUrl, selfieUrl] = await Promise.all([
        uploadKYCDocument(idFront.blob, 'id-front'),
        uploadKYCDocument(idBack.blob, 'id-back'),
        uploadKYCDocument(selfie.blob, 'selfie'),
      ]);
      await submitKYC({
        idType: form.idType,
        fullName: form.fullName,
        dateOfBirth: form.dateOfBirth,
        address: form.address,
        idFrontUrl,
        idBackUrl,
        selfieUrl,
      });
      toast.success('KYC submitted! We will review within 24-48 hours.');
      setLocation('/settings');
    } catch (e: unknown) {
      toast.error((e as Error).message || 'Submission failed. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return <Layout><div className="p-8 text-center text-muted-foreground">Sign in to complete KYC</div></Layout>;
  }

  return (
    <Layout>
      {/* Header */}
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 py-3 flex items-center gap-3">
        <button onClick={() => step > 1 ? setStep(s => (s - 1) as Step) : setLocation('/settings')}
          className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center">
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 className="text-base font-bold text-foreground">Identity Verification</h1>
          <p className="text-xs text-muted-foreground">Step {step} of 4</p>
        </div>
      </div>

      {/* Progress */}
      <div className="flex gap-1 px-4 py-3">
        {[1, 2, 3, 4].map(s => (
          <div key={s} className={cn('flex-1 h-1.5 rounded-full transition-all', s <= step ? 'bg-primary' : 'bg-secondary')} />
        ))}
      </div>

      <div className="px-4 py-4 space-y-5 pb-32">

        {/* ─── STEP 1: Personal info ─── */}
        {step === 1 && (
          <>
            <div className="bg-gradient-to-br from-pink-50 to-rose-50 dark:from-secondary dark:to-card rounded-2xl p-5 flex items-start gap-4">
              <Shield size={32} className="text-primary flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-foreground">Identity Verification (KYC)</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Verifying your identity builds trust with buyers and sellers and unlocks higher selling limits.
                  Your data is encrypted and stored securely.
                </p>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">ID Type</label>
              <div className="grid grid-cols-2 gap-2">
                {ID_TYPES.map(({ id, label }) => (
                  <button key={id} onClick={() => setForm(p => ({ ...p, idType: id }))}
                    className={cn('px-3 py-3 rounded-xl border-2 text-sm font-medium transition-all text-left',
                      form.idType === id ? 'border-primary bg-primary/5 text-foreground' : 'border-border text-muted-foreground')}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {[
              { key: 'fullName', label: 'Full Legal Name', placeholder: 'As it appears on your ID', type: 'text' },
              { key: 'dateOfBirth', label: 'Date of Birth', placeholder: '', type: 'date' },
              { key: 'address', label: 'Residential Address', placeholder: 'Street, City, Postal Code', type: 'text' },
            ].map(({ key, label, placeholder, type }) => (
              <div key={key}>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">{label}</label>
                <input
                  type={type}
                  value={form[key as keyof typeof form]}
                  onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))}
                  placeholder={placeholder}
                  className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
                />
              </div>
            ))}
          </>
        )}

        {/* ─── STEP 2: ID Front ─── */}
        {step === 2 && (
          <>
            <div>
              <h3 className="font-bold text-foreground mb-1">ID Document — Front</h3>
              <p className="text-sm text-muted-foreground mb-4">Take a clear photo of the front of your {ID_TYPES.find(t => t.id === form.idType)?.label ?? 'ID'}. Make sure all text is readable.</p>
            </div>

            <label className={cn('block w-full aspect-video rounded-2xl border-2 border-dashed cursor-pointer overflow-hidden transition-all',
              idFront ? 'border-primary' : 'border-border hover:border-primary/50')}>
              {idFront ? (
                <img src={idFront.preview} alt="ID front" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-3">
                  <div className="w-16 h-16 rounded-2xl bg-secondary flex items-center justify-center">
                    <Upload size={28} className="text-muted-foreground" />
                  </div>
                  <p className="font-semibold text-foreground">Upload or take photo</p>
                  <p className="text-sm text-muted-foreground">JPG, PNG, WebP accepted</p>
                </div>
              )}
              <input type="file" accept="image/*" capture="environment" className="hidden"
                onChange={e => handleIdPhoto(e.target.files?.[0], 'front')} />
            </label>

            {idFront && (
              <label className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-border text-sm text-muted-foreground cursor-pointer hover:bg-secondary transition-colors">
                <RefreshCw size={14} />
                Retake Photo
                <input type="file" accept="image/*" capture="environment" className="hidden"
                  onChange={e => handleIdPhoto(e.target.files?.[0], 'front')} />
              </label>
            )}

            <div className="bg-amber-50 dark:bg-amber-950/30 rounded-xl p-4 flex items-start gap-3">
              <AlertCircle size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
              <ul className="text-xs text-amber-700 dark:text-amber-300 space-y-1">
                <li>Ensure the photo is well-lit and in focus</li>
                <li>All four corners of the document must be visible</li>
                <li>No glare or shadows covering text</li>
              </ul>
            </div>
          </>
        )}

        {/* ─── STEP 3: ID Back ─── */}
        {step === 3 && (
          <>
            <div>
              <h3 className="font-bold text-foreground mb-1">ID Document — Back</h3>
              <p className="text-sm text-muted-foreground mb-4">Now upload the back of your document.</p>
            </div>

            <label className={cn('block w-full aspect-video rounded-2xl border-2 border-dashed cursor-pointer overflow-hidden transition-all',
              idBack ? 'border-primary' : 'border-border hover:border-primary/50')}>
              {idBack ? (
                <img src={idBack.preview} alt="ID back" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-3">
                  <div className="w-16 h-16 rounded-2xl bg-secondary flex items-center justify-center">
                    <Upload size={28} className="text-muted-foreground" />
                  </div>
                  <p className="font-semibold text-foreground">Upload back of document</p>
                </div>
              )}
              <input type="file" accept="image/*" capture="environment" className="hidden"
                onChange={e => handleIdPhoto(e.target.files?.[0], 'back')} />
            </label>

            {idBack && (
              <label className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-border text-sm text-muted-foreground cursor-pointer hover:bg-secondary transition-colors">
                <RefreshCw size={14} />
                Retake Photo
                <input type="file" accept="image/*" capture="environment" className="hidden"
                  onChange={e => handleIdPhoto(e.target.files?.[0], 'back')} />
              </label>
            )}
          </>
        )}

        {/* ─── STEP 4: Selfie ─── */}
        {step === 4 && (
          <>
            <div>
              <h3 className="font-bold text-foreground mb-1">Live Selfie</h3>
              <p className="text-sm text-muted-foreground mb-4">
                We will guide you through a quick head-movement check to verify you are present.
                Make sure you are in a well-lit area.
              </p>
            </div>

            {selfie ? (
              <div className="space-y-3">
                <div className="relative rounded-2xl overflow-hidden aspect-[3/4] max-w-xs mx-auto border-2 border-primary">
                  <img src={selfie.preview} alt="Selfie" className="w-full h-full object-cover" />
                  <div className="absolute bottom-0 left-0 right-0 bg-black/40 py-2 text-center text-white text-sm font-medium">
                    Selfie captured
                  </div>
                </div>
                <button onClick={() => { setSelfie(null); setSelfieStep(0); setSelfieMsg(''); }}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-border text-sm text-muted-foreground hover:bg-secondary transition-colors">
                  <RefreshCw size={14} />Retake Selfie
                </button>
              </div>
            ) : !cameraActive ? (
              <div className="space-y-4">
                <div className="flex flex-col items-center py-10 bg-secondary/40 rounded-2xl gap-4">
                  <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
                    <Camera size={36} className="text-primary" />
                  </div>
                  <p className="font-semibold text-foreground">Ready for selfie verification</p>
                  <p className="text-sm text-muted-foreground text-center max-w-xs px-4">
                    You will be guided through a short head movement. The selfie is captured automatically.
                  </p>
                </div>
                {cameraError && (
                  <div className="bg-destructive/10 rounded-xl p-4 flex items-start gap-3">
                    <AlertCircle size={16} className="text-destructive flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-destructive">{cameraError}</p>
                  </div>
                )}
                <button onClick={startCamera} className="w-full btn-primary flex items-center justify-center gap-2">
                  <Camera size={16} />Start Camera
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Selfie guidance message */}
                <div className="text-center py-2">
                  <p className="text-base font-semibold text-foreground">{selfieMsg}</p>
                  <div className="flex gap-1 justify-center mt-2">
                    {SELFIE_STEPS.map((_, i) => (
                      <div key={i} className={cn('w-2 h-2 rounded-full transition-all', i <= selfieStep ? 'bg-primary' : 'bg-secondary')} />
                    ))}
                  </div>
                </div>

                {/* Camera feed with oval overlay */}
                <div className="relative rounded-2xl overflow-hidden aspect-[3/4] max-w-xs mx-auto bg-black">
                  <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover scale-x-[-1]" />
                  {/* Face oval guide */}
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="w-48 h-64 rounded-[50%] border-4 border-primary border-dashed opacity-80" />
                  </div>
                  {capturing && (
                    <div className="absolute inset-0 bg-white/80 flex items-center justify-center">
                      <Loader2 size={36} className="text-primary animate-spin" />
                    </div>
                  )}
                </div>
                <canvas ref={canvasRef} className="hidden" />

                <button onClick={stopCamera}
                  className="w-full py-3 rounded-xl border border-border text-sm text-muted-foreground hover:bg-secondary transition-colors">
                  Cancel
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* CTA */}
      <div className="fixed bottom-16 md:bottom-0 left-0 right-0 md:left-64 px-4 py-3 bg-background border-t border-border">
        {step < 4 ? (
          <button
            onClick={() => {
              if (step === 1 && (!form.fullName || !form.dateOfBirth)) {
                toast.error('Fill in your full name and date of birth');
                return;
              }
              if (step === 2 && !idFront) { toast.error('Upload the front of your ID'); return; }
              if (step === 3 && !idBack) { toast.error('Upload the back of your ID'); return; }
              setStep(s => (s + 1) as Step);
            }}
            className="w-full btn-primary py-4 text-base flex items-center justify-center gap-2"
          >
            Continue
          </button>
        ) : (
          <button
            onClick={handleSubmit}
            disabled={submitting || !selfie}
            className="w-full btn-primary py-4 text-base flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {submitting ? <><Loader2 size={18} className="animate-spin" />Submitting…</> : <><Check size={18} />Submit Verification</>}
          </button>
        )}
      </div>
    </Layout>
  );
}
