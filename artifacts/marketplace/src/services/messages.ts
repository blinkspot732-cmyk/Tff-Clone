import { supabase, type Chat, type Message, type MessageKind } from '@/lib/supabase';
import { offlineDB } from '@/lib/db';

const PROFILE_SELECT = 'id, handle, display_name, avatar_url, verified, is_online, last_seen';

export async function getChats(): Promise<Chat[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return offlineDB.getChats();

  const { data, error } = await supabase
    .from('chats')
    .select(`
      *,
      products(id, title, price_cents, product_images(id, url, sort_order)),
      buyer:profiles!buyer_id(${PROFILE_SELECT}),
      seller:profiles!seller_id(${PROFILE_SELECT})
    `)
    .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`)
    .order('last_message_at', { ascending: false });

  if (error) return offlineDB.getChats();
  const chats = data as Chat[];
  offlineDB.saveChats(chats);
  return chats;
}

export async function getOrCreateChat(sellerId: string, productId: string): Promise<{ chat: Chat; isNew: boolean }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  if (user.id === sellerId) throw new Error('Cannot chat with yourself');

  const { data: existing } = await supabase
    .from('chats')
    .select('*')
    .eq('buyer_id', user.id)
    .eq('seller_id', sellerId)
    .eq('product_id', productId)
    .maybeSingle();

  if (existing) return { chat: existing as Chat, isNew: false };

  const { data, error } = await supabase
    .from('chats')
    .insert({ buyer_id: user.id, seller_id: sellerId, product_id: productId })
    .select()
    .single();
  if (error) throw error;
  return { chat: data as Chat, isNew: true };
}

export async function getMessages(chatId: string): Promise<Message[]> {
  const cached = await offlineDB.getMessages(chatId);

  const { data, error } = await supabase
    .from('messages')
    .select(`*, profiles!sender_id(${PROFILE_SELECT})`)
    .eq('chat_id', chatId)
    .order('created_at', { ascending: true });

  if (error) return cached;
  const messages = data as Message[];
  offlineDB.saveMessages(messages);
  return messages;
}

export async function sendMessage(
  chatId: string,
  body: string,
  extras?: {
    kind?: MessageKind;
    imageUrl?: string;
    latitude?: number;
    longitude?: number;
    offerCents?: number;
  }
): Promise<Message> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const kind: MessageKind = extras?.kind ?? (
    extras?.imageUrl ? 'image' :
    (extras?.latitude != null) ? 'location' :
    extras?.offerCents ? 'offer' :
    'text'
  );

  const { data, error } = await supabase
    .from('messages')
    .insert({
      chat_id: chatId,
      sender_id: user.id,
      kind,
      body: body || '',
      image_url: extras?.imageUrl ?? null,
      latitude: extras?.latitude ?? null,
      longitude: extras?.longitude ?? null,
      offer_cents: extras?.offerCents ?? null,
      offer_status: extras?.offerCents ? 'pending' : null,
    })
    .select(`*, profiles!sender_id(*)`)
    .single();
  if (error) throw error;
  return data as Message;
}

export async function markMessagesRead(chatId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase
    .from('messages')
    .update({ read_at: new Date().toISOString() })
    .eq('chat_id', chatId)
    .neq('sender_id', user.id)
    .is('read_at', null);
}

export async function sendImageMessage(chatId: string, file: Blob): Promise<Message> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const path = `chat-images/${chatId}/${Date.now()}.webp`;
  const { error: upErr } = await supabase.storage.from('chat-images').upload(path, file, { contentType: 'image/webp' });
  if (upErr) throw upErr;
  const { data: { publicUrl } } = supabase.storage.from('chat-images').getPublicUrl(path);
  return sendMessage(chatId, '', { kind: 'image', imageUrl: publicUrl });
}

export async function sendLocationMessage(chatId: string, latitude: number, longitude: number): Promise<Message> {
  return sendMessage(chatId, 'Shared a location', { kind: 'location', latitude, longitude });
}

export async function sendOfferMessage(chatId: string, offerCents: number): Promise<Message> {
  return sendMessage(chatId, `Offer sent`, { kind: 'offer', offerCents });
}

export async function respondToOffer(messageId: string, status: 'accepted' | 'declined'): Promise<void> {
  await supabase.from('messages').update({ offer_status: status }).eq('id', messageId);
}

export function subscribeToMessages(chatId: string, onMessage: (msg: Message) => void) {
  const channel = supabase
    .channel(`chat:${chatId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` },
      (payload) => onMessage(payload.new as Message),
    )
    .subscribe();
  return () => supabase.removeChannel(channel);
}

export function subscribeToTyping(chatId: string, onTyping: (userId: string, isTyping: boolean) => void) {
  const channel = supabase
    .channel(`typing:${chatId}`)
    .on('broadcast', { event: 'typing' }, (payload) => {
      onTyping(payload.payload.userId, payload.payload.isTyping);
    })
    .subscribe();
  return { channel, unsubscribe: () => supabase.removeChannel(channel) };
}

export async function broadcastTyping(channel: ReturnType<typeof supabase.channel>, userId: string, isTyping: boolean) {
  await channel.send({ type: 'broadcast', event: 'typing', payload: { userId, isTyping } });
}

export async function deleteChat(chatId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from('messages').delete().eq('chat_id', chatId);
  await supabase.from('chats').delete().eq('id', chatId);
}

export async function deleteAllChats(): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { data: chats } = await supabase
    .from('chats')
    .select('id')
    .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`);
  if (!chats?.length) return;
  const ids = chats.map((c: { id: string }) => c.id);
  await supabase.from('messages').delete().in('chat_id', ids);
  await supabase.from('chats').delete().in('id', ids);
}

export async function getTotalUnread(): Promise<number> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return 0;
  const { data } = await supabase
    .from('chats')
    .select('buyer_unread, seller_unread, buyer_id, seller_id')
    .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`);
  if (!data) return 0;
  return data.reduce((sum, c) => sum + (c.buyer_id === user.id ? (c.buyer_unread ?? 0) : (c.seller_unread ?? 0)), 0);
}
