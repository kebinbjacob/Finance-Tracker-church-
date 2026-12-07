Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      },
    });
  }

  const { to, family_name, receipt_number, amount, payment_date, payment_method } = await req.json();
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
      from: Deno.env.get('RECEIPT_FROM_EMAIL') || 'Salem AG Church <onboarding@resend.dev>',
      to: [to],
      subject: `Receipt ${receipt_number} — SALEM ASSEMBLIES OF GOD CHURCH`,
      html: `
        <div style="font-family:Georgia,serif;max-width:600px;margin:auto;padding:28px;background:#fce7f3;border:2px solid #1e293b;border-radius:8px;color:#0f172a;">
          <div style="display:flex;align-items:center;gap:14px;border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:18px;">
            <svg width="52" height="58" viewBox="0 0 60 68" xmlns="http://www.w3.org/2000/svg" style="flex-shrink:0;">
              <rect x="4" y="4" width="52" height="12" rx="2" fill="none" stroke="#0f172a" stroke-width="2.5"/>
              <text x="30" y="13" text-anchor="middle" font-family="Arial,sans-serif" font-size="6.5" font-weight="bold" fill="#0f172a">ASSEMBLIES OF GOD</text>
              <path d="M4 18 H56 V40 C56 54 30 64 30 64 C30 64 4 54 4 40 Z" fill="none" stroke="#0f172a" stroke-width="2.5"/>
              <text x="30" y="46" text-anchor="middle" font-family="Georgia,serif" font-size="22" font-weight="bold" font-style="italic" fill="#0f172a">AG</text>
            </svg>
            <div>
              <div style="font-family:Arial,sans-serif;font-size:20px;font-weight:900;letter-spacing:0.5px;">SALEM ASSEMBLIES OF GOD CHURCH</div>
              <div style="font-family:Arial,sans-serif;font-size:12px;font-weight:700;">MUTTUMON, KUMBANAD P.O. - 689 547</div>
              <div style="font-family:Arial,sans-serif;font-size:12px;font-weight:700;">THIRUVALLA, PATHANAMTHITTA</div>
            </div>
          </div>
          <div style="display:flex;justify-content:space-between;font-family:Arial,sans-serif;font-size:14px;margin-bottom:18px;">
            <div><strong>No.</strong> ${receipt_number}</div>
            <div><strong>Date :</strong> ${payment_date}</div>
          </div>
          <p style="font-size:16px;font-style:italic;margin:14px 0;">
            Received with thanks from <strong style="font-style:normal;border-bottom:1px dotted #0f172a;padding:0 8px;">${family_name}</strong>
          </p>
          <p style="font-size:16px;font-style:italic;margin:14px 0;">
            the sum of Rupees <strong style="font-style:normal;border-bottom:1px dotted #0f172a;padding:0 8px;">₹ ${amount}</strong>
            <span style="font-size:12px;font-style:normal;color:#475569;">(${payment_method})</span>
          </p>
          <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:36px;font-family:Arial,sans-serif;">
            <div style="font-size:22px;font-weight:700;border-bottom:2px solid #0f172a;padding-right:36px;">₹ ${amount}</div>
            <div style="text-align:center;">
              <div style="border-top:1.5px solid #0f172a;padding-top:4px;font-size:12px;font-weight:600;">System Generated — No Signature Needed</div>
            </div>
          </div>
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
