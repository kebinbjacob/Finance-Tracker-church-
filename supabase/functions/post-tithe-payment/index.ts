import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' } });
  }
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const body = await req.json();
  const { data, error } = await supabase.rpc('post_tithe_payment_tx', {
    p_church_id: body.church_id,
    p_family_id: body.family_id,
    p_payment_date: body.payment_date,
    p_total_amount: body.total_amount,
    p_payment_method: body.payment_method,
    p_reference_number: body.reference_number ?? null,
    p_financial_account_id: body.financial_account_id,
    p_fund_id: body.fund_id,
    p_received_by: body.received_by,
    p_remarks: body.remarks ?? null,
    p_allocations: body.allocations,
  });
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400 });
  return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
});
