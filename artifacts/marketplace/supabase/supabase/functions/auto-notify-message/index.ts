/**
 * Edge Function: auto-notify-message
 *
 * Triggered by a Supabase webhook on messages INSERT.
 * Sends a notification to the chat partner when a new message arrives.
 *
 * Setup: In Supabase dashboard → Database → Webhooks → Create
 *   Table: messages, Event: INSERT
 *   URL: https://<project>.supabase.co/functions/v1/auto-notify-message
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    const payload = await req.json();
    const msg = payload.record;

    if (!msg) {
      return new Response('No record', { status: 400, headers: corsHeaders });
    }

    // Get chat to find the recipient
    const { data: chat, error: chatErr } = await supabase
      .from('chats')
      .select('buyer_id, seller_id')
      .eq('id', msg.chat_id)
      .single();

    if (chatErr || !chat) {
      return new Response('Chat not found', { status: 404, headers: corsHeaders });
    }

    const recipientId = msg.sender_id === chat.buyer_id ? chat.seller_id : chat.buyer_id;

    // Get sender profile
    const { data: sender } = await supabase
      .from('profiles')
      .select('display_name, handle')
      .eq('id', msg.sender_id)
      .single();

    const senderName = sender?.display_name ?? sender?.handle ?? 'Someone';
    const preview = msg.kind === 'text' ? (msg.body?.slice(0, 60) ?? '')
      : msg.kind === 'image' ? 'Sent an image'
      : msg.kind === 'location' ? 'Shared a location'
      : msg.kind === 'offer' ? 'Sent you an offer'
      : 'Sent a message';

    await supabase.from('notifications').insert({
      user_id: recipientId,
      kind: 'message',
      title: `New message from ${senderName}`,
      body: preview,
      link: `/chats/${msg.chat_id}`,
    });

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
