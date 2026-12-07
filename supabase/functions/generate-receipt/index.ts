import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { receipt_number } = await req.json();
  const { data, error } = await supabase.from('receipts').select('*').eq('receipt_number', receipt_number).maybeSingle();
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400 });
  return new Response(JSON.stringify({ receipt: data }), { headers: { 'Content-Type': 'application/json' } });
});
