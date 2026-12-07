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
        <div style="padding:12px;background:#ffffff;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:2px solid #000000;border-radius:4px;font-family:Georgia,serif;color:#000000;">
            <tr>
              <td style="padding:18px 20px;border-bottom:2px solid #0f172a;text-align:center;">
                <div style="font-family:Arial,sans-serif;font-size:17px;font-weight:900;line-height:1.2;">SALEM ASSEMBLIES OF GOD CHURCH</div>
                <div style="font-family:Arial,sans-serif;font-size:11px;font-weight:700;margin-top:3px;">MUTTUMON, KUMBANAD P.O. - 689 547</div>
                <div style="font-family:Arial,sans-serif;font-size:11px;font-weight:700;">THIRUVALLA, PATHANAMTHITTA</div>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 20px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family:Arial,sans-serif;font-size:13px;margin-bottom:14px;">
                  <tr>
                    <td align="left"><strong>No.</strong> ${receipt_number}</td>
                    <td align="right"><strong>Date :</strong> ${payment_date}</td>
                  </tr>
                </table>
                <p style="font-size:15px;font-style:italic;margin:10px 0;line-height:1.5;">
                  Received with thanks from <strong style="font-style:normal;border-bottom:1px dotted #0f172a;padding:0 6px;">${family_name}</strong>
                </p>
                <p style="font-size:15px;font-style:italic;margin:10px 0;line-height:1.5;">
                  the sum of Rupees <strong style="font-style:normal;border-bottom:1px dotted #0f172a;padding:0 6px;">₹ ${amount}</strong>
                  <span style="font-size:12px;font-style:normal;color:#475569;">(${payment_method})</span>
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:26px;font-family:Arial,sans-serif;">
                  <tr>
                    <td align="left" valign="bottom">
                      <span style="font-size:20px;font-weight:700;border-bottom:2px solid #0f172a;padding-right:24px;">₹ ${amount}</span>
                    </td>
                    <td align="right" valign="bottom">
                      <div style="display:inline-block;border-top:1.5px solid #0f172a;padding-top:4px;font-size:11px;font-weight:600;text-align:center;">
                        System Generated — No Signature Needed
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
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
