import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { expense_id, paid_by } = await req.json();
  const { error } = await supabase.from('expenses').update({ status: 'paid', paid_by, paid_at: new Date().toISOString() }).eq('id', expense_id);
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400 });
  return new Response(JSON.stringify({ status: 'paid' }), { headers: { 'Content-Type': 'application/json' } });
});
