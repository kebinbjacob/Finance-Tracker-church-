import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { table, id, user_id, reason } = await req.json();
  const { error } = await supabase.from(table).update({ status: 'reversed' }).eq('id', id);
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400 });
  await supabase.from('audit_logs').insert({ user_id, action: 'TRANSACTION_REVERSED', entity_type: table, entity_id: id, new_values: { reason } });
  return new Response(JSON.stringify({ status: 'reversed' }), { headers: { 'Content-Type': 'application/json' } });
});
