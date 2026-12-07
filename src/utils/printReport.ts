/**
 * Utility untuk mencetak laporan ke PDF yang andal di semua browser dan iframe preview.
 * Menggunakan teknik hidden print iframe untuk mengisolasi konten dokumen laporan,
 * memastikan tidak ada konflik overflow/fixed positioning dari modal atau layout applet.
 */

export function printElementToPdf(elementId: string, title: string = 'Laporan Eksekutif Wildlife Hazard Management') {
  const contentEl = document.getElementById(elementId) || document.getElementById('print-container') || document.getElementById('print-report-content');
  if (!contentEl) {
    // Fallback standard window.print
    window.print();
    return;
  }

  // Cek apakah sudah ada print iframe sebelumnya, jika ada hapus
  const existingFrame = document.getElementById('print-service-iframe') as HTMLIFrameElement;
  if (existingFrame) {
    existingFrame.remove();
  }

  // Buat iframe baru
  const iframe = document.createElement('iframe');
  iframe.id = 'print-service-iframe';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = 'none';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    window.print();
    return;
  }

  // Salin seluruh stylesheet link dan style dari dokumen induk agar tampilan tailwind dan font identik
  let headStyles = '';
  document.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
    headStyles += node.outerHTML + '\n';
  });

  const html = `
    <!DOCTYPE html>
    <html lang="id">
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        ${headStyles}
        <style>
          @page {
            size: A4 portrait;
            margin: 10mm 10mm 12mm 10mm;
          }
          html, body {
            background-color: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
            font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            width: 100% !important;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            box-sizing: border-box !important;
          }
          .print\\:hidden, aside, nav, header {
            display: none !important;
          }
          .break-inside-avoid, .print-avoid-break {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .break-before-page, .print-page-break {
            page-break-before: always !important;
            break-before: page !important;
          }
          table {
            width: 100% !important;
            border-collapse: collapse !important;
          }
        </style>
      </head>
      <body>
        <div style="padding: 10px 15px;">
          ${contentEl.outerHTML}
        </div>
      </body>
    </html>
  `;

  doc.open();
  doc.write(html);
  doc.close();

  // Berikan jeda sejenak agar stylesheet dan font termuat sempurna sebelum trigger dialog print
  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (e) {
      console.warn('Iframe print error, falling back to window.print():', e);
      window.print();
    }
  }, 400);
}
