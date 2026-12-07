import { PDFDocument, StandardFonts, rgb } from 'https://esm.sh/pdf-lib@1.17.1';

async function buildReceiptPdfBase64(opts: {
  receipt_number: string;
  payment_date: string;
  family_name: string;
  amount: string;
  payment_method: string;
}): Promise<string> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 340]);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const italic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);

  const black = rgb(0, 0, 0);
  page.drawRectangle({ x: 18, y: 18, width: 559, height: 304, borderColor: black, borderWidth: 2, color: rgb(1, 1, 1) });

  // AG Shield Logo
  page.drawRectangle({ x: 34, y: 294, width: 46, height: 11, borderColor: black, borderWidth: 1.5 });
  page.drawText('ASSEMBLIES OF GOD', { x: 36, y: 297, size: 4.2, font: bold, color: black });
  page.drawRectangle({ x: 34, y: 254, width: 46, height: 38, borderColor: black, borderWidth: 1.5 });
  page.drawText('AG', { x: 43, y: 265, size: 18, font: italic, color: black });

  page.drawText('SALEM ASSEMBLIES OF GOD CHURCH', { x: 115, y: 288, size: 16, font: bold, color: black });
  page.drawText('MUTTUMON, KUMBANAD P.O. - 689 547', { x: 175, y: 270, size: 10, font: bold, color: black });
  page.drawText('THIRUVALLA, PATHANAMTHITTA', { x: 200, y: 256, size: 10, font: bold, color: black });
  page.drawLine({ start: { x: 28, y: 244 }, end: { x: 567, y: 244 }, thickness: 1.5, color: black });

  page.drawText(`No. ${opts.receipt_number}`, { x: 34, y: 218, size: 11, font: bold, color: black });
  page.drawText(`Date : ${opts.payment_date}`, { x: 430, y: 218, size: 11, font: bold, color: black });

  page.drawText(`Received with thanks from   ${opts.family_name}`, { x: 34, y: 175, size: 13, font: italic, color: black });
  page.drawText(`the sum of Rupees   INR ${opts.amount}  (${opts.payment_method})`, { x: 34, y: 140, size: 13, font: italic, color: black });

  page.drawText(`INR ${opts.amount}`, { x: 34, y: 55, size: 16, font: bold, color: black });
  page.drawLine({ start: { x: 34, y: 48 }, end: { x: 170, y: 48 }, thickness: 1.5, color: black });

  page.drawLine({ start: { x: 360, y: 65 }, end: { x: 560, y: 65 }, thickness: 1, color: black });
  page.drawText('System Generated — No Signature Needed', { x: 362, y: 50, size: 9, font, color: black });

  const bytes = await pdfDoc.save();
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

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

  const pdfBase64 = await buildReceiptPdfBase64({
    receipt_number,
    payment_date,
    family_name,
    amount,
    payment_method,
  });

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
      attachments: [
        {
          filename: `${receipt_number}.pdf`,
          content: pdfBase64,
        },
      ],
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
