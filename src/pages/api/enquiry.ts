import type { APIRoute } from 'astro';
import { enquirySchema } from '../../lib/enquiry';
import { forwardEnquiry } from '../../lib/google-enquiry';
import { appsScriptEndpoint, productionReady, release } from '../../lib/production';

const limit = 20000;
const respond = (status: number, body: Record<string, unknown>, extra?: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', ...extra
  } });

const unavailable = () => respond(503, { message: 'Der Eingang Ihrer Anfrage konnte nicht bestätigt werden. Bitte versuchen Sie es später erneut.' });
const invalid = () => respond(422, { message: 'Bitte überprüfen Sie Ihre Angaben.' });

export const POST: APIRoute = async ({ request, url }) => {
  const endpoint = appsScriptEndpoint(release.appsScriptUrl);
  if (!productionReady(url) || !endpoint) return unavailable();
  if (request.headers.get('origin') !== url.origin) return respond(403, { message: 'Bitte senden Sie die Anfrage direkt über das Offertformular.' });
  const type = request.headers.get('content-type') || '';
  if (!/^(multipart\/form-data|application\/x-www-form-urlencoded)(?:;|$)/i.test(type)) {
    return respond(415, { message: 'Ungültiges Formularformat.' });
  }
  if (Number(request.headers.get('content-length') || 0) > limit) return respond(413, { message: 'Formular zu gross.' });
  let form: FormData;
  const reader = request.body?.getReader();
  if (!reader) return invalid();
  try {
    const bytes = new Uint8Array(limit);
    let size = 0;
    while (true) {
      const read = await reader.read();
      if (read.done) break;
      if (size + read.value.length > limit) {
        await reader.cancel().catch(() => {});
        return respond(413, { message: 'Formular zu gross.' });
      }
      bytes.set(read.value, size);
      size += read.value.length;
    }
    form = await new Response(bytes.subarray(0, size), { headers: { 'Content-Type': type } }).formData();
  } catch {
    return invalid();
  }
  const parsed = enquirySchema.safeParse({
    postcode: form.get('postcode'), municipality: form.get('municipality'), gardenSize: form.get('gardenSize'),
    tasks: form.getAll('tasks'), frequency: form.get('frequency'), notes: form.get('notes') ?? '',
    fullName: form.get('fullName'), contactMethod: form.get('contactMethod'), contact: form.get('contact'),
    privacyAccepted: form.get('privacyAccepted'), website: form.get('website') ?? ''
  });
  if (!parsed.success) return invalid();

  const result = await forwardEnquiry(endpoint, parsed.data);
  if (result.ok === true) return respond(result.duplicate ? 200 : 201, { ok: true, reference: result.reference, duplicate: result.duplicate });
  switch (result.code) {
    case 'invalid': return invalid();
    case 'duplicate': return respond(409, { message: 'Eine gleichlautende Anfrage wurde bereits übermittelt. Bitte warten Sie auf unsere Rückmeldung.' });
    case 'rate_limited': return respond(429, { message: 'Zu viele Anfragen. Bitte versuchen Sie es später erneut.' }, { 'Retry-After': '600' });
    default: return unavailable();
  }
};
