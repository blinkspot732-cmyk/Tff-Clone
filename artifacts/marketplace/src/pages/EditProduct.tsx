import { useState, useRef, useEffect } from 'react';
import { useLocation, useParams } from 'wouter';
import { ArrowLeft, Camera, X, Plus, Loader2, Save } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { getProduct, updateProduct, uploadProductImage } from '@/services/products';
import { compressImage } from '@/lib/imageUtils';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { Product } from '@/lib/supabase';

const CONDITIONS = ['New', 'Like New', 'Good', 'Fair', 'Poor'];

export default function EditProductPage() {
  const [, setLocation] = useLocation();
  const params = useParams<{ id: string }>();
  const { user } = useAuth();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('1');
  const [condition, setCondition] = useState('');
  const [isNegotiable, setIsNegotiable] = useState(false);
  const [existingImages, setExistingImages] = useState<{ id: string; url: string }[]>([]);
  const [newImages, setNewImages] = useState<{ file: Blob; preview: string }[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [categoryId, setCategoryId] = useState('');

  useEffect(() => {
    supabase.from('categories').select('id,name').order('sort_order').then(({ data }) => {
      if (data) setCategories(data as { id: string; name: string }[]);
    });
  }, []);

  useEffect(() => {
    if (!params.id) return;
    getProduct(params.id).then(p => {
      if (!p) { toast.error('Product not found'); setLocation('/profile'); return; }
      if (p.seller_id !== user?.id) { toast.error('Not authorized'); setLocation('/profile'); return; }
      setProduct(p);
      setTitle(p.title ?? '');
      setDescription(p.description ?? '');
      setPrice(((p.price_cents ?? 0) / 100).toString());
      setStock((p.stock ?? 1).toString());
      setCondition(p.condition ?? '');
      setIsNegotiable(p.is_negotiable ?? false);
      setExistingImages((p.product_images ?? []).map((img: { id: string; url: string }) => ({ id: img.id, url: img.url })));
      setCategoryId(p.category_id ?? '');
      setLoading(false);
    });
  }, [params.id, user]);

  const handleNewImages = async (files: FileList | null) => {
    if (!files) return;
    const remaining = 10 - existingImages.length - newImages.length;
    const arr = Array.from(files).slice(0, remaining);
    const processed = await Promise.all(arr.map(async f => {
      const compressed = await compressImage(f);
      return { file: compressed, preview: URL.createObjectURL(compressed) };
    }));
    setNewImages(p => [...p, ...processed]);
  };

  const removeExistingImage = async (imgId: string) => {
    await supabase.from('product_images').delete().eq('id', imgId);
    setExistingImages(p => p.filter(i => i.id !== imgId));
  };

  const removeNewImage = (idx: number) => {
    setNewImages(p => { URL.revokeObjectURL(p[idx].preview); return p.filter((_, i) => i !== idx); });
  };

  const handleSave = async () => {
    if (!product || !user) return;
    if (!title.trim()) { toast.error('Title is required'); return; }
    if (!price || Number(price) <= 0) { toast.error('Enter a valid price'); return; }

    setSaving(true);
    try {
      const newUrls = await Promise.all(newImages.map((img, i) => uploadProductImage(img.file, `img-${Date.now()}-${i}.webp`)));
      if (newUrls.length > 0) {
        const nextOrder = existingImages.length;
        await supabase.from('product_images').insert(
          newUrls.map((url, i) => ({ product_id: product.id, url, sort_order: nextOrder + i })),
        );
      }
      await updateProduct(product.id, {
        title: title.trim(),
        description: description.trim(),
        price_cents: Math.round(Number(price) * 100),
        stock: Number(stock),
        condition: condition.toLowerCase(),
        is_negotiable: isNegotiable,
        category_id: categoryId || undefined,
      });
      toast.success('Product updated!');
      setLocation('/profile');
    } catch (e: unknown) {
      toast.error((e as Error).message || 'Could not save changes');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64">
          <Loader2 size={28} className="animate-spin text-primary" />
        </div>
      </Layout>
    );
  }

  const totalImages = existingImages.length + newImages.length;

  return (
    <Layout>
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => setLocation('/profile')} className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center">
            <ArrowLeft size={18} />
          </button>
          <h1 className="text-base font-bold text-foreground">Edit Product</h1>
        </div>
        <button onClick={handleSave} disabled={saving} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-white text-sm font-semibold disabled:opacity-60">
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          Save
        </button>
      </div>

      <div className="px-4 py-5 space-y-5 pb-32">
        {/* Images */}
        <section>
          <h3 className="font-bold text-foreground mb-3">Photos</h3>
          <div className="flex gap-2 flex-wrap">
            {existingImages.map(img => (
              <div key={img.id} className="relative w-20 h-20 rounded-xl overflow-hidden flex-shrink-0 border border-border">
                <img src={img.url} alt="" className="w-full h-full object-cover" />
                <button onClick={() => removeExistingImage(img.id)} className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 flex items-center justify-center">
                  <X size={10} className="text-white" />
                </button>
              </div>
            ))}
            {newImages.map((img, i) => (
              <div key={i} className="relative w-20 h-20 rounded-xl overflow-hidden flex-shrink-0 border border-primary/40">
                <img src={img.preview} alt="" className="w-full h-full object-cover" />
                <button onClick={() => removeNewImage(i)} className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 flex items-center justify-center">
                  <X size={10} className="text-white" />
                </button>
                <div className="absolute bottom-1 left-1 w-3 h-3 rounded-full bg-primary" title="New" />
              </div>
            ))}
            {totalImages < 10 && (
              <button onClick={() => fileRef.current?.click()} className="w-20 h-20 rounded-xl border-2 border-dashed border-border flex flex-col items-center justify-center gap-1 hover:border-primary/50 transition-colors">
                <Camera size={16} className="text-muted-foreground" />
                <span className="text-[9px] text-muted-foreground">Add</span>
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" multiple accept="image/*" className="hidden" onChange={e => handleNewImages(e.target.files)} />
        </section>

        {/* Title */}
        <section>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Product Title</label>
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Pink Handbag"
            className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm" />
        </section>

        {/* Description */}
        <section>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Description</label>
          <textarea value={description} onChange={e => setDescription(e.target.value)} rows={4} maxLength={1000}
            className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm resize-none" />
        </section>

        {/* Category */}
        <section>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Category</label>
          <select value={categoryId} onChange={e => setCategoryId(e.target.value)}
            className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm">
            <option value="">Select category</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </section>

        {/* Condition */}
        <section>
          <label className="text-xs font-medium text-muted-foreground mb-2 block">Condition</label>
          <div className="flex flex-wrap gap-2">
            {CONDITIONS.map(c => (
              <button key={c} onClick={() => setCondition(c)}
                className={cn('px-3 py-1.5 rounded-full text-sm font-medium border transition-all',
                  condition === c ? 'bg-primary text-white border-primary' : 'border-border text-muted-foreground')}>
                {c}
              </button>
            ))}
          </div>
        </section>

        {/* Price & Stock */}
        <section className="space-y-3">
          <h3 className="font-bold text-foreground">Price & Stock</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Price</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">₹</span>
                <input value={price} onChange={e => setPrice(e.target.value)} type="number"
                  className="w-full pl-7 pr-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm" />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Stock</label>
              <input value={stock} onChange={e => setStock(e.target.value)} type="number" min="0"
                className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm" />
            </div>
          </div>
        </section>

        {/* Negotiable */}
        <section>
          <button onClick={() => setIsNegotiable(p => !p)}
            className={cn('w-full flex items-center justify-between px-4 py-4 rounded-xl border-2 transition-all',
              isNegotiable ? 'border-primary bg-primary/5' : 'border-border')}>
            <div className="text-left">
              <p className="text-sm font-semibold text-foreground">Price Negotiable</p>
              <p className="text-xs text-muted-foreground">Allow buyers to make offers</p>
            </div>
            <div className={cn('w-10 h-6 rounded-full transition-all relative flex-shrink-0', isNegotiable ? 'bg-primary' : 'bg-secondary border border-border')}>
              <div className={cn('absolute top-1 w-4 h-4 rounded-full bg-white shadow-sm transition-all', isNegotiable ? 'left-5' : 'left-1')} />
            </div>
          </button>
        </section>

        <button onClick={handleSave} disabled={saving}
          className="w-full py-4 rounded-2xl bg-primary text-white font-bold text-base flex items-center justify-center gap-2 disabled:opacity-60">
          {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
          Save Changes
        </button>
      </div>
    </Layout>
  );
}
