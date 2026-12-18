const htmlEntities: Readonly<Record<string, string>> = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' };

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, char => htmlEntities[char] ?? char);
}

// Keep the same content and idempotency semantics as the text version. No pixels or remote assets.
export function brandedEmail(subject: string, text: string) {
  const paragraphs = text.split(/\n\n+/).map(part=>'<p style="line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere">'+escapeHtml(part)+'</p>').join('');
  return '<!doctype html><html lang="pt-BR"><body style="background:#f4f7fa;color:#142b40;font-family:Arial,sans-serif;padding:20px"><main style="max-width:600px;margin:auto;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:24px"><p style="font-weight:bold;color:#087f83">PLACA CAR</p><h1 style="font-size:22px">'+escapeHtml(subject)+'</h1>'+paragraphs+'</main></body></html>';
}
