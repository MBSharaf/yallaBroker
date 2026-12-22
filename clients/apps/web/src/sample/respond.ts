export const json = (data: unknown, status = 200) =>
  new Response(data === undefined ? null : JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

export const problem = (status: number, errorCode: string) => json({ status, title: errorCode, errorCode }, status);

export const done = () => new Response(null, { status: 204 });

/** A build without a server cannot send mail, take applications or charge cards, so it says that instead of pretending. */
export const notOpen = () => problem(503, 'SERVICE_NOT_OPEN');

export function pageOf<T>(items: T[], url: URL, defaultSize = 24) {
  const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
  const pageSize = Math.max(1, Number(url.searchParams.get('pageSize') ?? defaultSize) || defaultSize);
  return { items: items.slice((page - 1) * pageSize, page * pageSize), page, pageSize, totalCount: items.length, hasNextPage: page * pageSize < items.length };
}

/** A one-page PDF with a title, for the sample documents. The title must be in Latin letters. */
export function pdfUrl(title: string) {
  const text = `BT /F1 26 Tf 60 740 Td (${title.replace(/[()\\]/g, '')}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const at = body.length;
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return at;
  });
  const start = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((at) => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  return URL.createObjectURL(new Blob([body], { type: 'application/pdf' }));
}
