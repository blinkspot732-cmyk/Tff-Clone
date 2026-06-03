import { useState, useEffect, useRef } from 'react';
import { useParams, useLocation } from 'wouter';
import { ArrowLeft, Send, Image, MapPin, Tag, X, Check, CheckCheck, Navigation, ExternalLink } from 'lucide-react';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import {
  getMessages, sendMessage, sendImageMessage, sendLocationMessage, sendOfferMessage,
  respondToOffer, subscribeToMessages, subscribeToTyping, broadcastTyping, markMessagesRead
} from '@/services/messages';
import { avatarUrl } from '@/services/users';
import { useAuth } from '@/contexts/AuthContext';
import { compressImage } from '@/lib/imageUtils';
import { supabase } from '@/lib/supabase';
import { formatPrice } from '@/lib/supabase';
import { toast } from 'sonner';
import type { Message, Chat } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

function MapPreview({ lat, lng }: { lat: number; lng: number }) {
  const staticMap = `https://staticmap.openstreetmap.de/staticmap.php?center=${lat},${lng}&zoom=15&size=280x140&maptype=mapnik&markers=${lat},${lng},red-pushpin`;
  const mapsUrl = `https://www.google.com/maps?q=${lat},${lng}`;
  return (
    <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="block rounded-2xl overflow-hidden border border-border relative group">
      <img src={staticMap} alt="Location" className="w-[200px] h-[120px] object-cover"
        onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
        <div className="bg-white/90 rounded-xl px-3 py-1.5 flex items-center gap-1.5 text-xs font-semibold text-foreground opacity-0 group-hover:opacity-100 transition-opacity">
          <ExternalLink size={12} />Open Maps
        </div>
      </div>
      <div className="absolute bottom-0 left-0 right-0 px-2 py-1.5 bg-gradient-to-t from-black/60 to-transparent">
        <div className="flex items-center gap-1 text-white text-xs">
          <MapPin size={11} /><span>Shared location</span>
        </div>
      </div>
    </a>
  );
}

async function moderateMessage(content: string, chatId: string, userId: string) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/moderate-content`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
        'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY as string,
      },
      body: JSON.stringify({ content, content_type: 'message', user_id: userId, chat_id: chatId }),
    }).catch(() => {});
  } catch { /* silent */ }
}

export default function ChatRoomPage() {
  const { id: chatId } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const [chat, setChat] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [showOffer, setShowOffer] = useState(false);
  const [offerAmount, setOfferAmount] = useState('');
  const [gettingLocation, setGettingLocation] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const typingChannel = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!user || !chatId) return;
    supabase
      .from('chats')
      .select(`
        *,
        products(id, title, price_cents, currency, product_images(id, url, sort_order)),
        buyer:profiles!buyer_id(*),
        seller:profiles!seller_id(*)
      `)
      .eq('id', chatId)
      .single()
      .then(({ data }) => setChat(data as Chat));

    getMessages(chatId).then(setMessages);
    markMessagesRead(chatId);

    const unsub = subscribeToMessages(chatId, msg => {
      setMessages(prev => {
        if (prev.some(m => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
      markMessagesRead(chatId);
    });

    const { channel, unsubscribe } = subscribeToTyping(chatId, (uid, isTyping) => {
      if (uid !== user.id) setPartnerTyping(isTyping);
    });
    typingChannel.current = channel;

    return () => { unsub(); unsubscribe(); };
  }, [user, chatId]);

  useEffect(() => { bottomRef.current?.scrollIntoView(); }, [messages.length]);

  const handleTyping = () => {
    if (!typingChannel.current || !user) return;
    broadcastTyping(typingChannel.current, user.id, true);
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => {
      if (typingChannel.current && user) broadcastTyping(typingChannel.current, user.id, false);
    }, 2000);
  };

  const handleSend = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    const content = text;
    setText('');
    try {
      await sendMessage(chatId!, content);
      // Background Groq message moderation (fire-and-forget)
      moderateMessage(content, chatId!, user!.id);
    } catch { toast.error('Could not send'); setText(content); }
    finally { setSending(false); }
  };

  const handleImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file, 800, 0.8);
      await sendImageMessage(chatId!, compressed);
    } catch { toast.error('Could not send image'); }
    e.target.value = '';
  };

  const handleLocation = () => {
    if (!navigator.geolocation) { toast.error('Geolocation not supported'); return; }
    setGettingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async pos => {
        try {
          await sendLocationMessage(chatId!, pos.coords.latitude, pos.coords.longitude);
        } catch { toast.error('Could not send location'); }
        finally { setGettingLocation(false); }
      },
      () => { toast.error('Could not get your location'); setGettingLocation(false); },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  const handleOffer = async () => {
    const amount = Number(offerAmount);
    if (!amount || amount <= 0) { toast.error('Enter a valid amount'); return; }
    try {
      await sendOfferMessage(chatId!, amount * 100);
      setShowOffer(false);
      setOfferAmount('');
    } catch { toast.error('Could not send offer'); }
  };

  const handleRespondOffer = async (messageId: string, status: 'accepted' | 'declined') => {
    try {
      await respondToOffer(messageId, status);
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, offer_status: status } : m));
      toast.success(status === 'accepted' ? 'Offer accepted!' : 'Offer declined');
    } catch { toast.error('Could not respond to offer'); }
  };

  if (!user) return null;
  const partner = chat ? (chat.buyer_id === user.id ? chat.seller : chat.buyer) : null;
  const productCurrency = chat?.products?.currency ?? 'INR';

  return (
    <div className="flex flex-col h-screen bg-background md:ml-64">
      <div className="flex-shrink-0 flex items-center gap-3 px-4 py-3 bg-background/90 backdrop-blur-md border-b border-border">
        <button onClick={() => setLocation('/chats')} className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center flex-shrink-0">
          <ArrowLeft size={18} />
        </button>
        {partner && (
          <>
            <div className="relative flex-shrink-0">
              <img src={avatarUrl(partner, 40)} alt={partner.display_name} className="w-10 h-10 rounded-full object-cover" />
              {partner.is_online && <div className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-background" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-foreground text-sm truncate">{partner.display_name ?? partner.handle}</span>
                {partner.verified && <VerifiedBadge size="sm" />}
              </div>
              <p className="text-xs text-muted-foreground">{partner.is_online ? 'Online' : 'Offline'}</p>
            </div>
          </>
        )}
      </div>

      {chat?.products && (
        <div className="flex-shrink-0 flex items-center gap-3 px-4 py-2 bg-secondary/60 border-b border-border">
          {(chat.products.product_images ?? []).sort((a, b) => a.sort_order - b.sort_order)[0] && (
            <img src={chat.products.product_images![0].url} alt="" className="w-10 h-10 rounded-xl object-cover flex-shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-foreground truncate">{chat.products.title}</p>
            <p className="text-xs text-primary font-semibold">{formatPrice(chat.products.price_cents, productCurrency)}</p>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.map(msg => {
          const mine = msg.sender_id === user.id;
          const isRead = !!msg.read_at;
          return (
            <div key={msg.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[78%] space-y-1', mine ? 'items-end' : 'items-start', 'flex flex-col')}>
                {msg.kind === 'image' && msg.image_url && (
                  <div className={cn('rounded-2xl overflow-hidden', mine ? 'rounded-tr-sm' : 'rounded-tl-sm')}>
                    <img src={msg.image_url} alt="sent image" className="max-w-[220px] max-h-[220px] object-cover" />
                  </div>
                )}
                {msg.kind === 'location' && msg.latitude != null && msg.longitude != null && (
                  <div className={cn(mine ? 'rounded-tr-sm' : 'rounded-tl-sm')}>
                    <MapPreview lat={msg.latitude} lng={msg.longitude} />
                  </div>
                )}
                {msg.kind === 'offer' && (
                  <div className={cn('px-4 py-3 rounded-2xl border-2 min-w-[180px]', mine ? 'border-primary/30 bg-primary/10 rounded-tr-sm' : 'border-emerald-200 bg-emerald-50 dark:bg-emerald-950 rounded-tl-sm')}>
                    <div className="flex items-center gap-2 mb-1.5">
                      <Tag size={14} className="text-primary" />
                      <span className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Offer</span>
                    </div>
                    <p className="text-xl font-bold text-foreground">
                      {msg.offer_cents ? formatPrice(msg.offer_cents, productCurrency) : msg.body}
                    </p>
                    {msg.offer_status && msg.offer_status !== 'pending' && (
                      <span className={cn('text-xs font-semibold mt-1 inline-block capitalize px-2 py-0.5 rounded-full', msg.offer_status === 'accepted' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600')}>
                        {msg.offer_status}
                      </span>
                    )}
                    {!mine && (!msg.offer_status || msg.offer_status === 'pending') && (
                      <div className="flex gap-2 mt-2.5">
                        <button onClick={() => handleRespondOffer(msg.id, 'accepted')} className="flex-1 py-1.5 rounded-xl bg-emerald-500 text-white text-xs font-semibold">Accept</button>
                        <button onClick={() => handleRespondOffer(msg.id, 'declined')} className="flex-1 py-1.5 rounded-xl bg-red-500 text-white text-xs font-semibold">Decline</button>
                      </div>
                    )}
                  </div>
                )}
                {msg.kind === 'text' && msg.body && (
                  <div className={cn('px-4 py-2.5 rounded-2xl text-sm', mine ? 'bg-primary text-white rounded-tr-sm' : 'bg-white dark:bg-card border border-border text-foreground rounded-tl-sm')}>
                    {msg.body}
                  </div>
                )}
                <div className={cn('flex items-center gap-1 px-1', mine ? 'justify-end' : 'justify-start')}>
                  <span className="text-[10px] text-muted-foreground">{format(new Date(msg.created_at), 'h:mm a')}</span>
                  {mine && (isRead ? <CheckCheck size={11} className="text-primary" /> : <Check size={11} className="text-muted-foreground" />)}
                </div>
              </div>
            </div>
          );
        })}
        {partnerTyping && (
          <div className="flex justify-start">
            <div className="bg-white dark:bg-card border border-border rounded-2xl rounded-tl-sm px-4 py-3 flex gap-1 items-center">
              {[0,1,2].map(i => <div key={i} className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />)}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {showOffer && (
        <div className="flex-shrink-0 px-4 py-3 bg-secondary/80 border-t border-border space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-foreground">Send Offer</span>
            <button onClick={() => setShowOffer(false)}><X size={16} /></button>
          </div>
          <div className="flex gap-2">
            <div className="flex-1 relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-medium text-sm">₹</span>
              <input value={offerAmount} onChange={e => setOfferAmount(e.target.value)} type="number" placeholder="Amount"
                className="w-full pl-7 pr-4 py-2.5 rounded-xl border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" />
            </div>
            <button onClick={handleOffer} className="px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold">Send</button>
          </div>
        </div>
      )}

      <div className="flex-shrink-0 flex items-end gap-2 px-4 py-3 bg-background border-t border-border" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleImage} />
        <button onClick={() => fileRef.current?.click()} title="Send image" className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center flex-shrink-0 hover:bg-secondary/80 transition-colors">
          <Image size={16} className="text-muted-foreground" />
        </button>
        <button onClick={handleLocation} title="Share location" disabled={gettingLocation}
          className={cn('w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors', gettingLocation ? 'bg-primary/20 text-primary' : 'bg-secondary hover:bg-secondary/80')}>
          <Navigation size={16} className={cn('text-muted-foreground', gettingLocation && 'text-primary animate-pulse')} />
        </button>
        <button onClick={() => setShowOffer(true)} title="Send offer" className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center flex-shrink-0 hover:bg-secondary/80 transition-colors">
          <Tag size={16} className="text-muted-foreground" />
        </button>
        <div className="flex-1 relative">
          <textarea value={text} onChange={e => { setText(e.target.value); handleTyping(); }}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
            placeholder="Type a message..." rows={1}
            className="w-full px-4 py-2.5 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm resize-none max-h-24" />
        </div>
        <button onClick={handleSend} disabled={!text.trim() || sending}
          className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center flex-shrink-0 disabled:opacity-50 transition-all active:scale-95">
          <Send size={16} className="text-white" />
        </button>
      </div>
    </div>
  );
}
