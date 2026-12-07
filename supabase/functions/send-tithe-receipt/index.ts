Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      },
    });
  }

  const { to, family_name, church_name, receipt_number, amount, currency, payment_date, payment_method } = await req.json();
  const resendApiKey = Deno.env.get('RESEND_API_KEY');

  if (!to) {
    return new Response(JSON.stringify({ skipped: true, reason: 'No family email address' }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!resendApiKey) {
    return new Response(JSON.stringify({ skipped: true, reason: 'RESEND_API_KEY not configured in Supabase secrets' }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: Deno.env.get('RECEIPT_FROM_EMAIL') || 'Church Finance <onboarding@resend.dev>',
      to: [to],
      subject: `Tithe Receipt ${receipt_number} — ${church_name}`,
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="color:#312e81;margin:0 0 8px;">${church_name}</h2>
          <p style="color:#64748b;font-size:14px;margin:0 0 20px;">Official Tithe Receipt</p>
          <table style="width:100%;font-size:14px;border-collapse:collapse;">
            <tr><td style="padding:6px 0;color:#64748b;">Receipt #</td><td style="padding:6px 0;font-weight:600;text-align:right;">${receipt_number}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Family</td><td style="padding:6px 0;font-weight:600;text-align:right;">${family_name}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Date</td><td style="padding:6px 0;text-align:right;">${payment_date}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Method</td><td style="padding:6px 0;text-align:right;">${payment_method}</td></tr>
            <tr style="border-top:1px solid #e2e8f0;"><td style="padding:12px 0 0;font-weight:700;">Amount</td><td style="padding:12px 0 0;font-weight:700;color:#059669;text-align:right;">${currency} ${amount}</td></tr>
          </table>
          <p style="color:#64748b;font-size:12px;margin-top:24px;">Thank you for your faithful stewardship.</p>
        </div>
      `,
    }),
  });

  const data = await res.json();
  return new Response(JSON.stringify(data), {
    status: res.ok ? 200 : 400,
    headers: { 'Content-Type': 'application/json' },
  });
});
