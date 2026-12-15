import type { Enquiry } from './enquiry';

const codes = ['invalid', 'duplicate', 'rate_limited', 'unavailable'] as const;
type ErrorCode = (typeof codes)[number];
type Result = { ok: true; reference: string; duplicate: boolean } | { ok: false; code: ErrorCode };
const unavailable: Result = { ok: false, code: 'unavailable' };
export const validReference = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{5,79}$/.test(value);

export async function forwardEnquiry(endpoint: URL, enquiry: Enquiry, send: typeof fetch = fetch): Promise<Result> {
  const signal = AbortSignal.timeout(12000);
  try {
    let response = await send(endpoint, {
      method: 'POST',
      redirect: 'manual',
      signal,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(enquiry)
    });

    // Apps Script's ContentService serves output from a separate one-time URL.
    // Fetch it with GET and never forward the enquiry body to a redirect target.
    if ([302, 303].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location) return unavailable;
      const redirect = new URL(location, endpoint);
      if (redirect.origin !== 'https://script.googleusercontent.com' || redirect.username || redirect.password ||
          redirect.pathname !== '/macros/echo') return unavailable;
      response = await send(redirect, { method: 'GET', redirect: 'error', signal, headers: { Accept: 'application/json' } });
    }
    if (!response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) {
      return unavailable;
    }
    const result: unknown = await response.json();
    if (!result || typeof result !== 'object' || !('ok' in result)) return unavailable;
    if (result.ok === true && 'reference' in result && validReference(result.reference)) {
      return { ok: true, reference: result.reference, duplicate: 'duplicate' in result && result.duplicate === true };
    }
    if (result.ok === false && 'code' in result && codes.includes(result.code as ErrorCode)) {
      return { ok: false, code: result.code as ErrorCode };
    }
    return unavailable;
  } catch {
    return unavailable;
  }
}
