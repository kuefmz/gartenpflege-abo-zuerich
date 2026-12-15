import type { APIRoute } from 'astro';
import { Redis } from '@upstash/redis';
import { enquirySchema } from '../../lib/enquiry';

export const prerender = false;
const respond = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });

export const POST: APIRoute = async ({ request, clientAddress }) => {
  if (process.env.ENABLE_ENQUIRIES !== 'true' || process.env.PUBLIC_LAUNCH_READY !== 'true') {
    return respond(503, { message: 'Anfragefunktion noch nicht freigeschaltet.' });
  }
  const env = process.env;
  if (!env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN || !env.OPERATOR_NAME || !env.OPERATOR_EMAIL || !env.OPERATOR_ADDRESS || !env.RATE_LIMIT_SECRET) {
    return respond(503, { message: 'Anfrageannahme nicht eingerichtet.' });
  }
  const redis = new Redis({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN });
  try {
    if (!request.headers.get('content-type')?.startsWith('multipart/form-data') && !request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) return respond(415, {message:'Ungültiges Formularformat.'});
    const bodySize = Number(request.headers.get('content-length') || '0');
    if (bodySize > 20000) return respond(413, { message: 'Formular zu gross.' });
    const form = await request.formData();
    // Compute throttle key without logging or persisting the raw IP.
    const clientIp = clientAddress || 'unknown';
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.RATE_LIMIT_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(clientIp));
    const fingerprint = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2,'0')).join('');
    const rateKey = `garden:rate:${fingerprint}`;
    const count = await redis.incr(rateKey);
    if (count === 1) await redis.expire(rateKey, 3600);
    if (count > 5) return respond(429, {message:'Zu viele Anfragen. Bitte später erneut versuchen.'});
    const candidate = {
      postcode: form.get('postcode'), municipality: form.get('municipality'), gardenSize: form.get('gardenSize'),
      tasks: form.getAll('tasks'), frequency: form.get('frequency'), notes: form.get('notes') ?? '',
      fullName: form.get('fullName'), contactMethod: form.get('contactMethod'), contact: form.get('contact'),
      privacyAccepted: form.get('privacyAccepted'), website: form.get('website') ?? ''
    };
    const parsed = enquirySchema.safeParse(candidate);
    if (!parsed.success) return respond(422, {message:'Bitte überprüfen Sie Ihre Angaben.', fields: parsed.error.flatten().fieldErrors});
    const reference = crypto.randomUUID();
    const stored = { reference, receivedAt: new Date().toISOString(), status:'stored', ...parsed.data };
    // No TTL: prevent accidental loss. Operator must implement explicit retention/deletion before launch.
    await redis.set(`garden:enquiry:${reference}`, stored);
    await redis.lpush('garden:enquiry:queue', reference);
    // Notifications are optional and never determine whether an already stored request is acknowledged.
    if (env.RESEND_API_KEY && env.NOTIFY_FROM_EMAIL && env.NOTIFY_TO_EMAIL) {
      try {
        const notification = await fetch('https://api.resend.com/emails', {
          method:'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type':'application/json' },
          body: JSON.stringify({ from:env.NOTIFY_FROM_EMAIL, to:[env.NOTIFY_TO_EMAIL], subject:`Neue Gartenpflege-Anfrage ${reference}`,
            text:`Eine Anfrage wurde privat gespeichert. Referenz: ${reference}. Bitte im privaten Speicher bearbeiten; keine Kontaktdaten per E-Mail.` })
        });
        if (!notification.ok) throw new Error(`Notification status ${notification.status}`);
      } catch {
        await redis.set(`garden:delivery-failed:${reference}`, { reference, failedAt:new Date().toISOString() });
        await redis.lpush('garden:delivery-failures', reference);
      }
    }
    return respond(201, {reference, message:'Anfrage sicher gespeichert.'});
  } catch (error) {
    // Do not echo errors or PII to the browser or logs.
    return respond(503, { message: 'Anfrage konnte nicht sicher gespeichert werden.' });
  }
};
