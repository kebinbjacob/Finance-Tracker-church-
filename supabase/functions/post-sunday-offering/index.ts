import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { session_id, verified_by } = await req.json();
  const { error } = await supabase.from('offering_sessions').update({ status: 'posted', verified_by, verified_at: new Date().toISOString() }).eq('id', session_id);
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400 });
  return new Response(JSON.stringify({ status: 'posted' }), { headers: { 'Content-Type': 'application/json' } });
});
