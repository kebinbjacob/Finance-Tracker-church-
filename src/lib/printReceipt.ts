export function printChurchReceipt(opts: {
  receiptNumber: string;
  date: string;
  familyName: string;
  amount: string;
  paymentMethod: string;
}) {
  const win = window.open('', '_blank', 'width=720,height=520');
  if (!win) return;

  win.document.write(`
    <!doctype html>
    <html>
      <head>
        <title>Receipt ${opts.receiptNumber}</title>
        <style>
          body { font-family: Georgia, serif; margin: 24px; background: #fff; }
          .receipt {
            width: 680px; height: 380px; box-sizing: border-box;
            margin: auto; padding: 28px 32px;
            display: flex; flex-direction: column; justify-content: space-between;
            background: #ffffff; border: 2px solid #000000; border-radius: 4px; color: #000000;
          }
          .header { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 18px; }
          .title { font-family: Arial, sans-serif; font-size: 20px; font-weight: 900; letter-spacing: 0.5px; }
          .sub { font-family: Arial, sans-serif; font-size: 12px; font-weight: 700; }
          .meta { display: flex; justify-content: space-between; font-family: Arial, sans-serif; font-size: 14px; margin-bottom: 18px; }
          .line { font-size: 16px; font-style: italic; margin: 14px 0; }
          .val { font-style: normal; font-weight: 700; border-bottom: 1px dotted #0f172a; padding: 0 8px; }
          .footer { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 36px; font-family: Arial, sans-serif; }
          .amt { font-size: 22px; font-weight: 700; border-bottom: 2px solid #0f172a; padding-right: 36px; }
          .sig { border-top: 1.5px solid #0f172a; padding-top: 4px; font-size: 13px; font-weight: 600; text-align: center; }
          @page { size: A5 landscape; margin: 10mm; }
          @media print { body { margin: 0; } }
        </style>
      </head>
      <body>
        <div class="receipt">
          <div class="header">
            <img src="/ag-logo.png" alt="AG Logo" style="width:56px;height:56px;object-fit:contain;flex-shrink:0;" />
            <div>
              <div class="title">SALEM ASSEMBLIES OF GOD CHURCH</div>
              <div class="sub">MUTTUMON, KUMBANAD P.O. - 689 547</div>
              <div class="sub">THIRUVALLA, PATHANAMTHITTA</div>
            </div>
          </div>
          <div class="meta">
            <div><strong>No.</strong> ${opts.receiptNumber}</div>
            <div><strong>Date :</strong> ${opts.date}</div>
          </div>
          <p class="line">Received with thanks from <span class="val">${opts.familyName}</span></p>
          <p class="line">the sum of Rupees <span class="val">₹ ${opts.amount}</span> <span style="font-size:12px;font-style:normal;">(${opts.paymentMethod})</span></p>
          <div class="footer">
            <div class="amt">₹ ${opts.amount}</div>
            <div class="sig">System Generated — No Signature Needed</div>
          </div>
        </div>
        <script>window.onload = () => { window.print(); };</script>
      </body>
    </html>
  `);
  win.document.close();
}
