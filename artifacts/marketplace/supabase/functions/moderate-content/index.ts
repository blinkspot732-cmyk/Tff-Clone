import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const GROQ_API_KEY = Deno.env.get('GROQ_API_KEY') ?? '';

async function moderateWithGroq(content: string, contentType: 'message' | 'product'): Promise<{
  flagged: boolean;
  reason: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  action: 'allow' | 'warn' | 'remove' | 'suspend';
}> {
  const systemPrompt = `You are a content moderation AI for a marketplace app. Analyze the ${contentType} content and determine if it violates policies.

Policies:
- No illegal goods (drugs, weapons, stolen items, counterfeit products)
- No sexual exploitation or adult content
- No harassment, hate speech, or threats
- No fraud or scams
- No spam

Respond ONLY with valid JSON in this format:
{"flagged": boolean, "reason": "brief reason or empty string", "severity": "low|medium|high|critical", "action": "allow|warn|remove|suspend"}

severity: low=minor, medium=borderline, high=clear violation, critical=illegal/dangerous
action: allow=ok, warn=borderline, remove=remove content, suspend=suspend seller account`;

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${GROQ_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'llama-3.1-8b-instant',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Analyze this ${contentType}: "${content.slice(0, 2000)}"` }
      ],
      max_tokens: 200,
      temperature: 0.1,
    }),
  });

  if (!response.ok) throw new Error(`Groq API error: ${response.status}`);
  const data = await response.json();
  const text = data.choices[0]?.message?.content ?? '{}';

  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    return jsonMatch ? JSON.parse(jsonMatch[0]) : { flagged: false, reason: '', severity: 'low', action: 'allow' };
  } catch {
    return { flagged: false, reason: '', severity: 'low', action: 'allow' };
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    const { content, content_type, user_id, product_id, chat_id, message_id } = await req.json();

    if (!content || !content_type || !user_id) {
      return new Response(JSON.stringify({ error: 'Missing fields' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const result = await moderateWithGroq(content, content_type);

    if (result.flagged) {
      // Log the flag
      await supabase.from('reports').insert({
        reporter_id: user_id,
        reported_user_id: user_id,
        product_id: product_id ?? null,
        reason: `AI: ${result.reason}`,
        details: `Auto-flagged: ${result.action} | severity: ${result.severity}`,
        status: 'open',
      }).then(() => {});

      if (result.action === 'suspend') {
        // Suspend the seller
        await supabase.from('profiles').update({
          status: 'suspended',
          suspension_reason: result.reason,
          suspended_at: new Date().toISOString(),
        }).eq('id', user_id);

        // Archive their products
        await supabase.from('products').update({ status: 'archived' }).eq('seller_id', user_id);

        // Notify seller
        await supabase.from('notifications').insert({
          user_id,
          kind: 'suspension',
          title: 'Account Suspended',
          body: `Your account was suspended due to a policy violation: ${result.reason}. You can appeal this decision.`,
          link: '/appeals',
        });
      } else if (result.action === 'remove' && product_id) {
        await supabase.from('products').update({ status: 'archived' }).eq('id', product_id);
      }
    }

    return new Response(JSON.stringify({ ...result, user_id }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
