import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );
    const GROQ_API_KEY = Deno.env.get('GROQ_API_KEY') ?? '';

    const { appeal_id } = await req.json();
    if (!appeal_id) return new Response(JSON.stringify({ error: 'appeal_id required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const { data: appeal } = await supabase
      .from('appeals')
      .select('*, profiles!user_id(status, suspension_reason, suspended_at, handle)')
      .eq('id', appeal_id)
      .single();

    if (!appeal) return new Response(JSON.stringify({ error: 'Appeal not found' }), { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const profile = appeal.profiles;
    const prompt = `You are an impartial appeal reviewer for a marketplace platform.

A seller was suspended. Review their appeal and determine if the suspension was justified.

Suspension reason: "${profile?.suspension_reason ?? 'Policy violation'}"
Suspended at: ${profile?.suspended_at ?? 'unknown'}
Seller handle: @${profile?.handle}
Appeal text: "${appeal.appeal_text}"

Guidelines:
- If the suspension was clearly a mistake or the appeal is compelling, recommend approval
- If there is clear evidence of policy violation, recommend rejection
- If borderline, escalate to human admin

Respond ONLY with valid JSON:
{"verdict": "approve|reject|escalate", "reasoning": "brief explanation (max 150 words)", "confidence": "high|medium|low"}`;

    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llama-3.1-8b-instant',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 300,
        temperature: 0.2,
      }),
    });

    const aiData = await res.json();
    const text = aiData.choices?.[0]?.message?.content ?? '{}';
    let verdict: { verdict: string; reasoning: string; confidence: string } = { verdict: 'escalate', reasoning: 'AI review failed', confidence: 'low' };

    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) verdict = JSON.parse(jsonMatch[0]);
    } catch { /* use default */ }

    // Update appeal with AI verdict
    await supabase.from('appeals').update({
      ai_verdict: verdict.verdict,
      ai_reasoning: verdict.reasoning,
      status: verdict.verdict === 'escalate' ? 'ai_reviewed' : verdict.verdict === 'approve' ? 'approved' : 'ai_reviewed',
      updated_at: new Date().toISOString(),
    }).eq('id', appeal_id);

    // If AI approves, reinstate the seller
    if (verdict.verdict === 'approve') {
      await supabase.from('profiles').update({
        status: 'active',
        suspension_reason: null,
        suspended_at: null,
      }).eq('id', appeal.user_id);

      // Restore their products
      await supabase.from('products').update({ status: 'active' })
        .eq('seller_id', appeal.user_id)
        .eq('status', 'archived');

      await supabase.from('notifications').insert({
        user_id: appeal.user_id,
        kind: 'appeal_approved',
        title: 'Appeal Approved',
        body: `Your appeal has been reviewed and approved. Your account has been reinstated. ${verdict.reasoning}`,
        link: '/profile',
      });
    } else {
      await supabase.from('notifications').insert({
        user_id: appeal.user_id,
        kind: 'appeal_reviewed',
        title: 'Appeal Under Review',
        body: `Your appeal has been reviewed by our AI system. ${verdict.reasoning}`,
        link: '/appeals',
      });
    }

    return new Response(JSON.stringify({ success: true, verdict: verdict.verdict, reasoning: verdict.reasoning }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
