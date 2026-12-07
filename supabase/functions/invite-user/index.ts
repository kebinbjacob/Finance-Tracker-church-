import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      },
    });
  }

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { email, full_name, church_id, role_id } = await req.json();

  const { data: invited, error } = await supabase.auth.admin.inviteUserByEmail(email, {
    data: { full_name, church_id },
  });
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400 });

  const userId = invited.user.id;
  await supabase.from('profiles').upsert({ id: userId, full_name, email, is_active: true });
  await supabase.from('church_memberships').upsert({ church_id, user_id: userId, is_active: true });
  await supabase.from('user_roles').upsert({ church_id, user_id: userId, role_id });

  return new Response(JSON.stringify({ user: invited.user }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
