import test from 'node:test';
import assert from 'node:assert/strict';
import { forwardEnquiry, validReference } from '../src/lib/google-enquiry.ts';
const endpoint = new URL('https://script.google.com/macros/s/test/exec');
const output = 'https://script.googleusercontent.com/macros/echo?fixture=1';

test('reads a Google content-service redirect without reposting the submission', async () => {
  const calls = [];
  const result = await forwardEnquiry(endpoint, { postcode: '8003' }, async (url, options) => {
    calls.push([url.toString(), options.method, options.body]);
    return calls.length === 1
      ? new Response(null, { status: 302, headers: { Location: output } })
      : Response.json({ ok: true, reference: 'GP-123456' });
  });
  assert.deepEqual(calls, [[endpoint.href, 'POST', '{"postcode":"8003"}'], [output, 'GET', undefined]]);
  assert.deepEqual(result, { ok: true, reference: 'GP-123456', duplicate: false });
});

test('fresh and duplicate success are distinguishable', async () => {
  assert.deepEqual(
    await forwardEnquiry(endpoint, {}, async () => Response.json({ ok: true, reference: 'GP-123456', duplicate: true })),
    { ok: true, reference: 'GP-123456', duplicate: true }
  );
});

test('predictable Google failures never confirm storage', async () => {
  const unexpected = [
    () => new Response('<html>Google sign in</html>'),
    () => Response.json({ ok: true }),
    () => Response.json({ success: true, reference: 'GP-123456' }),
    () => Response.json({ ok: true, reference: 'x' }),
    () => Response.json({ ok: true, reference: 'GP-123456' }, { status: 503 }),
  ];
  for (const result of unexpected) assert.deepEqual(await forwardEnquiry(endpoint, {}, async () => result()), { ok: false, code: 'unavailable' });
  assert.equal(validReference('GP-123456'), true);
  assert.deepEqual(
    await forwardEnquiry(endpoint, {}, async () => Response.json({ ok: false, code: 'rate_limited', reason: 'must not be returned' })),
    { ok: false, code: 'rate_limited' }
  );
});
