import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { expense_id, approved_by, action, reason } = await req.json();
  const status = action === 'reject' ? 'rejected' : 'approved';
  const { error } = await supabase.from('expenses').update({ status, approved_by, rejection_reason: reason ?? null }).eq('id', expense_id);
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400 });
  return new Response(JSON.stringify({ status }), { headers: { 'Content-Type': 'application/json' } });
});
