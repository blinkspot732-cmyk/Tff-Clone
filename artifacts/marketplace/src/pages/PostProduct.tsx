import { useState, useRef, useCallback, useEffect } from 'react';
import { useLocation } from 'wouter';
import { ArrowLeft, Camera, X, Plus, Tag, Check, Loader2, Info, Zap } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { createProduct, uploadProductImage } from '@/services/products';
import { compressImage } from '@/lib/imageUtils';
import { useAuth } from '@/contexts/AuthContext';
import { offlineDB } from '@/lib/db';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import LocationSearch from '@/components/LocationSearch';

const MAX_PRODUCTS = 5;

const RETURN_POLICIES = [
  { id: 'no-returns', label: 'No Returns', desc: 'All sales are final. No returns or exchanges accepted.' },
  { id: 'exchange-only', label: 'Exchange Only', desc: 'Item may be exchanged for another of equal value within 3 days of delivery.' },
  { id: '3-day-return', label: '3-Day Return', desc: 'Return within 3 days if item is unused and in its original packaging.' },
  { id: '7-day-return', label: '7-Day Return', desc: 'Return within 7 days if item is in the same condition as described.' },
  { id: '14-day-return', label: '14-Day Return', desc: 'Return within 14 days for any reason, no questions asked.' },
  { id: '30-day-return', label: '30-Day Return', desc: '30-day hassle-free returns. Buyer pays return shipping.' },
] as const;

type ReturnPolicyId = typeof RETURN_POLICIES[number]['id'];

const CONDITIONS = ['New', 'Like New', 'Good', 'Fair', 'Poor'];
const DELIVERY_OPTS = ['Pickup', 'Home Delivery', 'Courier'];
const ATTRIBUTES = ['Size', 'Color', 'Material', 'Style', 'Pattern'];

interface Category { id: string; name: string; slug: string }

interface FormState {
  title: string;
  description: string;
  category_id: string;
  brand: string;
  condition: string;
  price: string;
  discountPrice: string;
  stock: string;
  location: string;
  lat?: number;
  lon?: number;
  tags: string[];
  tagInput: string;
  deliveryOptions: string[];
  returnPolicy: ReturnPolicyId | '';
  isNegotiable: boolean;
  isNew: boolean;
  boost: boolean;
  attributes: Record<string, string>;
}

export default function PostProductPage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const [step, setStep] = useState(1);
  const [images, setImages] = useState<{ file: Blob; preview: string }[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [productCount, setProductCount] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>({
    title: '', description: '', category_id: '', brand: '', condition: '',
    price: '', discountPrice: '', stock: '1', location: '',
    tags: [], tagInput: '', deliveryOptions: [], returnPolicy: '',
    isNegotiable: false, isNew: false, boost: false, attributes: {},
  });
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    supabase.from('categories').select('id,name,slug').order('sort_order').then(({ data }) => {
      if (data) setCategories(data as Category[]);
    });
    if (user) {
      supabase.from('products').select('*', { count: 'exact', head: true })
        .eq('seller_id', user.id).neq('status', 'archived')
        .then(({ count }) => setProductCount(count ?? 0));
    }
  }, [user]);

  // Load draft on mount
  useEffect(() => {
    offlineDB.getDraft().then(draft => {
      if (draft && draft.title) {
        setForm(prev => ({ ...prev, ...(draft as unknown as Partial<FormState>) }));
      }
    });
  }, []);

  const set = (key: keyof FormState, val: unknown) => setForm(p => ({ ...p, [key]: val }));

  const handleImages = async (files: FileList | null) => {
    if (!files) return;
    const remaining = 10 - images.length;
    const arr = Array.from(files).slice(0, remaining);
    const processed = await Promise.all(arr.map(async f => {
      const compressed = await compressImage(f); // Targets <500KB
      return { file: compressed, preview: URL.createObjectURL(compressed) };
    }));
    setImages(p => [...p, ...processed]);
  };

  const removeImage = (i: number) => {
    setImages(p => { URL.revokeObjectURL(p[i].preview); return p.filter((_, idx) => idx !== i); });
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); setDragOver(false);
    handleImages(e.dataTransfer.files);
  }, [images]);

  const addTag = () => {
    const t = form.tagInput.trim().toLowerCase().replace(/\s+/g, '-');
    if (t && form.tags.length < 10 && !form.tags.includes(t)) {
      set('tags', [...form.tags, t]);
      set('tagInput', '');
    }
  };

  const toggleDelivery = (opt: string) => {
    set('deliveryOptions', form.deliveryOptions.includes(opt)
      ? form.deliveryOptions.filter(d => d !== opt)
      : [...form.deliveryOptions, opt]);
  };

  const saveDraft = async () => {
    await offlineDB.saveDraft({ ...form, imageCount: images.length });
    if (user) {
      try {
        let imageUrls: string[] = [];
        if (images.length > 0) {
          setUploading(true);
          imageUrls = await Promise.all(images.map((img, i) => uploadProductImage(img.file, `draft-${i}.webp`)));
          setUploading(false);
        }
        const { data: existing } = await supabase.from('products').select('id').eq('seller_id', user.id).eq('status', 'draft').limit(1).maybeSingle();
        if (existing) {
          await supabase.from('products').update({
            title: form.title.trim() || 'Untitled Draft',
            description: form.description.trim(),
            price_cents: form.price ? Math.round(Number(form.price) * 100) : 0,
            condition: form.condition.toLowerCase() || 'new',
            status: 'draft',
          }).eq('id', existing.id);
          if (imageUrls.length > 0) {
            await supabase.from('product_images').insert(imageUrls.map((url, i) => ({ product_id: existing.id, url, sort_order: i })));
          }
        } else {
          const { data: created } = await supabase.from('products').insert({
            seller_id: user.id,
            title: form.title.trim() || 'Untitled Draft',
            description: form.description.trim(),
            price_cents: form.price ? Math.round(Number(form.price) * 100) : 0,
            condition: form.condition.toLowerCase() || 'new',
            stock: Number(form.stock) || 1,
            status: 'draft',
          }).select('id').single();
          if (created && imageUrls.length > 0) {
            await supabase.from('product_images').insert(imageUrls.map((url, i) => ({ product_id: created.id, url, sort_order: i })));
          }
        }
        toast.success('Draft saved to your account');
      } catch {
        toast.success('Draft saved locally');
      }
    } else {
      toast.success('Draft saved locally');
    }
  };

  const handleSubmit = async () => {
    if (!user) { toast.error('Sign in to post'); return; }
    if (!form.title.trim()) { toast.error('Add a product title'); return; }
    if (!form.price || Number(form.price) <= 0) { toast.error('Enter a valid price'); return; }
    if (images.length === 0) { toast.error('Add at least one photo'); return; }

    // 5 product limit check
    if (productCount !== null && productCount >= MAX_PRODUCTS) {
      toast.error(`You can only have ${MAX_PRODUCTS} active listings. Archive an existing product to post a new one.`);
      return;
    }

    setUploading(true);
    try {
      const imageUrls = await Promise.all(images.map((img, i) => uploadProductImage(img.file, `img-${i}.webp`)));
      await createProduct({
        title: form.title.trim(),
        description: form.description.trim(),
        category_id: form.category_id || undefined,
        brand: form.brand.trim() || undefined,
        condition: form.condition.toLowerCase(),
        price_cents: Math.round(Number(form.price) * 100),
        original_price_cents: form.discountPrice ? Math.round(Number(form.discountPrice) * 100) : undefined,
        stock: Number(form.stock),
        location: form.location.trim(),
        tags: form.tags,
        delivery_options: form.deliveryOptions,
        return_policy: form.returnPolicy,
        is_negotiable: form.isNegotiable,
        is_boosted: form.boost,
        attributes: Object.keys(form.attributes).length > 0 ? form.attributes : undefined,
        status: 'active',
      }, imageUrls);
      await offlineDB.clearDraft();
      toast.success('Product posted successfully!');
      setLocation('/profile');
    } catch (e: unknown) {
      toast.error((e as Error).message || 'Could not post product');
    } finally {
      setUploading(false);
    }
  };

  if (!user) {
    return (
      <Layout>
        <div className="p-8 text-center">
          <p className="text-muted-foreground">Sign in to post products</p>
        </div>
      </Layout>
    );
  }

  const atLimit = productCount !== null && productCount >= MAX_PRODUCTS;

  return (
    <Layout>
      {/* Header */}
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => step > 1 ? setStep(s => s - 1) : setLocation('/')}
            className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center">
            <ArrowLeft size={18} />
          </button>
          <h1 className="text-base font-bold text-foreground">Post New Product</h1>
        </div>
        <button onClick={saveDraft} className="text-sm font-semibold text-primary hover:opacity-80">Save Draft</button>
      </div>

      {/* Product limit banner */}
      {productCount !== null && (
        <div className={cn('mx-4 mt-3 rounded-xl px-4 py-2.5 flex items-center gap-2 text-sm',
          atLimit ? 'bg-destructive/10 text-destructive' : 'bg-secondary/60 text-muted-foreground')}>
          <Info size={14} className="flex-shrink-0" />
          {atLimit
            ? `You have reached the ${MAX_PRODUCTS}-listing limit. Archive a listing to post a new one.`
            : `${MAX_PRODUCTS - productCount} listing${MAX_PRODUCTS - productCount === 1 ? '' : 's'} remaining`}
        </div>
      )}

      {/* Step indicator */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border mt-2">
        {[1, 2, 3].map(s => (
          <div key={s} className="flex items-center gap-2 flex-1">
            <div className={cn('w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-all',
              s < step ? 'bg-primary text-white' : s === step ? 'bg-primary text-white ring-4 ring-primary/20' : 'bg-secondary text-muted-foreground')}>
              {s < step ? <Check size={12} /> : s}
            </div>
            {s < 3 && <div className={cn('flex-1 h-1 rounded-full transition-all', s < step ? 'bg-primary' : 'bg-secondary')} />}
          </div>
        ))}
      </div>

      <div className="px-4 py-5 space-y-5 pb-52">
        {/* ─────────── STEP 1 ─────────── */}
        {step === 1 && (
          <>
            {/* Image upload */}
            <section>
              <div
                onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                onClick={() => images.length === 0 && fileRef.current?.click()}
                className={cn(
                  'relative border-2 border-dashed rounded-2xl p-8 text-center transition-all',
                  dragOver ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 cursor-pointer',
                  images.length > 0 && 'hidden',
                )}
              >
                <Camera size={32} className="text-muted-foreground mx-auto mb-3" />
                <p className="font-semibold text-foreground">Add Photos</p>
                <p className="text-sm text-muted-foreground mt-1">Up to 10 photos, compressed to under 500 KB each</p>
              </div>
              <input ref={fileRef} type="file" multiple accept="image/*" className="hidden" onChange={e => handleImages(e.target.files)} />

              {images.length > 0 && (
                <div className="flex gap-2 flex-wrap">
                  {images.map((img, i) => (
                    <div key={i} className="relative w-20 h-20 rounded-xl overflow-hidden flex-shrink-0 border border-border">
                      <img src={img.preview} alt="" className="w-full h-full object-cover" />
                      <button onClick={() => removeImage(i)} className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 flex items-center justify-center">
                        <X size={10} className="text-white" />
                      </button>
                    </div>
                  ))}
                  {images.length < 10 && (
                    <button onClick={() => fileRef.current?.click()} className="w-20 h-20 rounded-xl border-2 border-dashed border-border flex items-center justify-center hover:border-primary/50 transition-colors">
                      <Plus size={20} className="text-muted-foreground" />
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Basic Info */}
            <section className="space-y-3">
              <h3 className="font-bold text-foreground">Basic Information</h3>
              {[
                { key: 'title', label: 'Product Title', placeholder: 'e.g. Pink Handbag' },
                { key: 'brand', label: 'Brand (Optional)', placeholder: 'e.g. Lavie' },
              ].map(({ key, label, placeholder }) => (
                <div key={key}>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">{label}</label>
                  <input
                    value={form[key as 'title' | 'brand']}
                    onChange={e => set(key as keyof FormState, e.target.value)}
                    placeholder={placeholder}
                    className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
                  />
                </div>
              ))}

              {/* Category */}
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Category</label>
                <select value={form.category_id} onChange={e => set('category_id', e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm">
                  <option value="">Select category</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>

              {/* Condition */}
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Condition</label>
                <div className="flex flex-wrap gap-2">
                  {CONDITIONS.map(c => (
                    <button key={c} onClick={() => set('condition', c)}
                      className={cn('px-3 py-1.5 rounded-full text-sm font-medium border transition-all',
                        form.condition === c ? 'bg-primary text-white border-primary' : 'border-border text-muted-foreground hover:border-primary/40')}>
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Price & Stock */}
            <section className="space-y-3">
              <h3 className="font-bold text-foreground">Price & Stock</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Price</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-medium text-sm">₹</span>
                    <input value={form.price} onChange={e => set('price', e.target.value)} type="number" placeholder="0"
                      className="w-full pl-7 pr-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm" />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Original Price</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-medium text-sm">₹</span>
                    <input value={form.discountPrice} onChange={e => set('discountPrice', e.target.value)} type="number" placeholder="0"
                      className="w-full pl-7 pr-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm" />
                  </div>
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Stock Quantity</label>
                <input value={form.stock} onChange={e => set('stock', e.target.value)} type="number" min="1"
                  className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm" />
              </div>
            </section>

            {/* Description */}
            <section>
              <h3 className="font-bold text-foreground mb-2">Product Details</h3>
              <div className="relative">
                <textarea value={form.description} onChange={e => set('description', e.target.value)}
                  placeholder="Describe your product (size, color, material, usage, condition...)"
                  rows={5} maxLength={1000}
                  className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm resize-none" />
                <span className="absolute bottom-3 right-3 text-xs text-muted-foreground">{form.description.length}/1000</span>
              </div>
            </section>

            {/* Attributes */}
            <section>
              <h3 className="font-bold text-foreground mb-2">Product Attributes <span className="text-muted-foreground font-normal text-sm">(Optional)</span></h3>
              <div className="flex flex-wrap gap-2">
                {ATTRIBUTES.map(a => (
                  <button key={a}
                    onClick={() => { const val = form.attributes[a]; const next = { ...form.attributes }; if (val !== undefined) delete next[a]; else next[a] = ''; set('attributes', next); }}
                    className={cn('px-3 py-1.5 rounded-full text-sm font-medium border transition-all',
                      form.attributes[a] !== undefined ? 'bg-primary text-white border-primary' : 'border-border text-muted-foreground hover:border-primary/40')}>
                    {a}
                  </button>
                ))}
              </div>
              {Object.keys(form.attributes).length > 0 && (
                <div className="mt-3 space-y-2">
                  {Object.keys(form.attributes).map(attr => (
                    <div key={attr} className="flex items-center gap-2">
                      <span className="text-sm text-muted-foreground w-20 flex-shrink-0">{attr}:</span>
                      <input value={form.attributes[attr]}
                        onChange={e => set('attributes', { ...form.attributes, [attr]: e.target.value })}
                        placeholder={`Enter ${attr.toLowerCase()}`}
                        className="flex-1 px-3 py-2 rounded-xl border border-input bg-secondary/40 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* ─────────── STEP 2 ─────────── */}
        {step === 2 && (
          <>
            <section className="space-y-4">
              <h3 className="font-bold text-foreground">Location</h3>
              <LocationSearch
                value={form.location}
                onChange={(loc, lat, lon) => setForm(p => ({ ...p, location: loc, lat, lon }))}
                placeholder="Search your city or area"
              />
            </section>

            {/* Return Policy */}
            <section>
              <h3 className="font-bold text-foreground mb-1">Return Policy</h3>
              <p className="text-xs text-muted-foreground mb-3">Choose your return policy. Buyers will see this before purchasing.</p>
              <div className="space-y-2">
                {RETURN_POLICIES.map(({ id, label, desc }) => (
                  <button key={id}
                    onClick={() => set('returnPolicy', id)}
                    className={cn('w-full flex items-start gap-3 px-4 py-4 rounded-xl border-2 transition-all text-left',
                      form.returnPolicy === id ? 'border-primary bg-primary/5' : 'border-border')}>
                    <div className={cn('w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 mt-0.5',
                      form.returnPolicy === id ? 'border-primary bg-primary' : 'border-border')}>
                      {form.returnPolicy === id && <div className="w-2 h-2 rounded-full bg-white" />}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">{label}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Delivery */}
            <section>
              <h3 className="font-bold text-foreground mb-2">Delivery Options</h3>
              <div className="flex flex-wrap gap-2">
                {DELIVERY_OPTS.map(opt => (
                  <button key={opt} onClick={() => toggleDelivery(opt)}
                    className={cn('px-3 py-1.5 rounded-full text-sm font-medium border transition-all',
                      form.deliveryOptions.includes(opt) ? 'bg-primary text-white border-primary' : 'border-border text-muted-foreground')}>
                    {opt}
                  </button>
                ))}
              </div>
            </section>

            {/* Tags */}
            <section>
              <h3 className="font-bold text-foreground mb-2">Product Tags <span className="text-muted-foreground font-normal text-sm">(Optional)</span></h3>
              <div className="flex gap-2 mb-2">
                <input value={form.tagInput} onChange={e => set('tagInput', e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && addTag()}
                  placeholder="e.g. trendy, summer, partywear"
                  className="flex-1 px-4 py-2.5 rounded-xl border border-input bg-secondary/40 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" />
                <button onClick={addTag} className="px-4 py-2.5 rounded-xl bg-secondary border border-border text-sm font-medium">
                  <Tag size={14} />
                </button>
              </div>
              {form.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {form.tags.map(t => (
                    <span key={t} className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium">
                      #{t}
                      <button onClick={() => set('tags', form.tags.filter(x => x !== t))}><X size={10} /></button>
                    </span>
                  ))}
                </div>
              )}
              <p className="text-xs text-muted-foreground mt-1">Add up to 10 tags</p>
            </section>

            {/* Price type */}
            <section>
              <h3 className="font-bold text-foreground mb-3">Price Type</h3>
              <div className="space-y-2">
                {[
                  { label: 'Fixed Price', desc: 'Set a fixed price for your product', value: false },
                  { label: 'Negotiable', desc: 'Allow buyers to make offers', value: true },
                ].map(({ label, desc, value }) => (
                  <button key={label} onClick={() => set('isNegotiable', value)}
                    className={cn('w-full flex items-center gap-3 px-4 py-4 rounded-xl border-2 transition-all',
                      form.isNegotiable === value ? 'border-primary bg-primary/5' : 'border-border')}>
                    <div className={cn('w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0',
                      form.isNegotiable === value ? 'border-primary bg-primary' : 'border-border')}>
                      {form.isNegotiable === value && <div className="w-2 h-2 rounded-full bg-white" />}
                    </div>
                    <div className="text-left">
                      <p className="text-sm font-semibold text-foreground">{label}</p>
                      <p className="text-xs text-muted-foreground">{desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Boost */}
            <section>
              <h3 className="font-bold text-foreground mb-1">Boost Listing <span className="text-xs font-normal text-muted-foreground">(Optional)</span></h3>
              <p className="text-xs text-muted-foreground mb-3">Use your wallet balance to boost visibility after publishing.</p>
              <div className="bg-secondary/40 rounded-2xl p-4 flex items-center gap-3">
                <Zap size={20} className="text-primary flex-shrink-0" />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-foreground">Boost after publishing</p>
                  <p className="text-xs text-muted-foreground">Go to <strong>Wallet</strong> in your profile to top up and boost any listing with tiers from ₹99–₹999.</p>
                </div>
              </div>
            </section>
          </>
        )}

        {/* ─────────── STEP 3 ─────────── */}
        {step === 3 && (
          <section className="space-y-4">
            <h3 className="font-bold text-foreground text-lg">Preview Listing</h3>
            <div className="bg-white dark:bg-card rounded-2xl border border-border overflow-hidden">
              {images[0] && <img src={images[0].preview} alt="" className="w-full aspect-video object-cover" />}
              <div className="p-4 space-y-2">
                <h2 className="text-lg font-bold text-foreground">{form.title || 'Product Title'}</h2>
                <p className="text-2xl font-bold text-primary">₹{Number(form.price || 0).toLocaleString('en-IN')}</p>
                {form.discountPrice && (
                  <p className="text-sm text-muted-foreground line-through">₹{Number(form.discountPrice).toLocaleString('en-IN')}</p>
                )}
                {form.isNegotiable && (
                  <span className="text-xs px-2.5 py-1 rounded-full bg-pink-50 text-pink-600 border border-pink-200 font-medium">Negotiable</span>
                )}
                {form.description && <p className="text-sm text-muted-foreground">{form.description}</p>}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {form.condition && <span className="text-xs px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">{form.condition}</span>}
                  {form.location && <span className="text-xs px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">{form.location}</span>}
                </div>
                {form.returnPolicy && (
                  <p className="text-xs text-muted-foreground mt-2">
                    {RETURN_POLICIES.find(r => r.id === form.returnPolicy)?.label ?? form.returnPolicy}
                  </p>
                )}
              </div>
            </div>
            <div className="bg-emerald-50 dark:bg-emerald-950 rounded-2xl border border-emerald-200 dark:border-emerald-800 p-4 flex items-start gap-3">
              <Check size={18} className="text-emerald-500 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">Ready to Publish</p>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-0.5">Your listing will be visible to buyers once published.</p>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* CTA Bar */}
      <div className="fixed bottom-[56px] md:bottom-0 left-0 right-0 md:left-64 px-4 py-3 bg-background border-t border-border z-40">
        <button
          onClick={() => step < 3 ? setStep(s => s + 1) : handleSubmit()}
          disabled={uploading || (step === 3 && atLimit)}
          className="w-full btn-primary flex items-center justify-center gap-2 py-4 text-base disabled:opacity-50"
        >
          {uploading
            ? <><Loader2 size={18} className="animate-spin" />Publishing…</>
            : step < 3 ? 'Next' : 'Publish Listing'}
        </button>
        <p className="text-center text-xs text-muted-foreground mt-2">Step {step} of 3</p>
      </div>
    </Layout>
  );
}
