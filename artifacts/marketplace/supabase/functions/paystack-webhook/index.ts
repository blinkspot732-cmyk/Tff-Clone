import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { createHmac } from 'https://deno.land/std@0.177.0/node/crypto.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-paystack-signature',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );
    const PAYSTACK_SECRET = Deno.env.get('PAYSTACK_SECRET_KEY') ?? '';

    const body = await req.text();
    const signature = req.headers.get('x-paystack-signature') ?? '';

    // Verify Paystack signature
    const hash = createHmac('sha512', PAYSTACK_SECRET).update(body).digest('hex');
    if (hash !== signature) {
      return new Response('Invalid signature', { status: 400 });
    }

    const event = JSON.parse(body);

    if (event.event === 'charge.success') {
      const data = event.data;
      const reference = data.reference as string;
      const amountCents = data.amount as number;
      const metadata = data.metadata ?? {};

      // Find and update the pending transaction
      const { data: tx } = await supabase
        .from('wallet_transactions')
        .select('*')
        .eq('paystack_reference', reference)
        .eq('status', 'pending')
        .maybeSingle();

      if (tx) {
        // Mark transaction completed
        await supabase.from('wallet_transactions').update({ status: 'completed' }).eq('id', tx.id);

        // Credit wallet
        await supabase.from('seller_wallets')
          .upsert({ user_id: tx.user_id, balance_cents: amountCents, total_earned_cents: amountCents }, { onConflict: 'user_id', ignoreDuplicates: false });

        // Use RPC-style update
        await supabase.rpc('increment_wallet', { p_user_id: tx.user_id, p_amount: amountCents }).then(() => {});

        // Notify user
        await supabase.from('notifications').insert({
          user_id: tx.user_id,
          kind: 'wallet_topup',
          title: 'Wallet Topped Up',
          body: `₹${(amountCents / 100).toFixed(2)} has been added to your wallet.`,
          link: '/wallet',
        });
      } else if (metadata.user_id) {
        // Fallback: credit directly
        await supabase.from('wallet_transactions').insert({
          user_id: metadata.user_id,
          type: 'topup',
          amount_cents: amountCents,
          paystack_reference: reference,
          status: 'completed',
          description: 'Wallet top-up via Paystack',
        });
      }
    }

    return new Response('ok', { headers: corsHeaders });
  } catch (err) {
    console.error('Webhook error:', err);
    return new Response('error', { status: 500 });
  }
});
