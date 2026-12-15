# Gartenpflege Abo Zürich

Astro + TypeScript website for a proposed independent referral service, presently **preview only**. This is not a gardening company and does not assert that any partner serves Zurich. No public enquiries are accepted until the activation checklist is complete.

## Pages
`/`, `/leistungen/`, `/kosten/`, `/offerte/`, `/datenschutz/`, `/impressum/`; `/api/enquiry` server route; `/robots.txt`; production sitemap is generated only when `PUBLIC_LAUNCH_READY=true`.

## Local development

```sh
npm install
cp .env.example .env
npm run check
npm test
npm run build
npm run dev
```

The production build uses the Astro Node server adapter and requires Node 20.19+. On Vercel choose Astro framework, connect this GitHub repository, and set `PUBLIC_LAUNCH_READY=false` and `ENABLE_ENQUIRIES=false` for previews. Ensure preview URLs are access-controlled where available, and always contain noindex headers/robots directives. Do not connect the apex domain until legal identity, services and lead handling are approved. **No live preview URL is available until a deployment succeeds.**

## Before public launch – must complete

1. Verify the true operator's legal name, serviceable mailing address and email; set `OPERATOR_NAME`, `OPERATOR_ADDRESS`, `OPERATOR_EMAIL`. Do not repurpose an unrelated company's name/address.
2. Confirm the exact role (referral, information-only, or direct service), actual coverage and executable service partnerships. Rewrite CTA and description if operations differ; never imply an unverified gardening crew exists.
3. Verify actual hosting and processor/subprocessor locations, contractual safeguards, retention period (and deletion process), handling of access requests and breach process; replace preview-only privacy text with a complete, approved privacy notice before launch.
4. Provision dedicated private Upstash Redis; configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` as server-only secrets. Ensure operator has authenticated private access to the queue, and a documented deletion workflow. Store and queue are private; **no public administration UI**. Confirm persistence, backups and storage location.
5. Choose a confirmed notification inbox and verified sending domain, set `RESEND_API_KEY`, `NOTIFY_FROM_EMAIL`, `NOTIFY_TO_EMAIL`; alternatively establish and monitor the secure queue as the primary intake. Test email failure: database entry must persist and `garden:delivery-failures` must receive an alert. No data is forwarded to gardeners and no contact details are included in notification emails.
6. Enable public enquiry mode only after cross-device browser QA, validation / rate-limit / storage / notification-failure integration tests against configured staging infrastructure. Set **both** `PUBLIC_LAUNCH_READY=true` and `ENABLE_ENQUIRIES=true` only on approved production environment. The current server handler has per-IP hourly rate limiting and a honeypot, but more advanced distributed bot protection and retention automation may be necessary based on abuse.
7. Configure Vercel apex `gartenpflege-abo-zuerich.ch` and `www` redirect to apex via `vercel.json`, validate HTTPS cert and canonical response; **do not change unrelated DNS records**.
8. Add the verified domain to Google Search Console via an appropriate DNS TXT or HTML verification method. When the public site is approved and deployed, submit `https://gartenpflege-abo-zuerich.ch/sitemap-index.xml`; check URL Inspection for canonicals and page indexing. Do not submit preview URLs.
9. Use real licensed photographs if desired, documenting source and permission. The built-in artwork is original SVG illustration, not an unlicensed stock photograph.

## Form data behavior and limits

- `POST /api/enquiry` accepts small HTML form submissions, validates with Zod server-side, and requires explicit applicant acknowledgement of privacy notice.
- Disabled previews respond HTTP 503 and cannot store data.
- Successful submissions are stored under `garden:enquiry:{uuid}` and indexed in `garden:enquiry:queue`. HTTP 201 is returned only after successful storage and queuing. If Redis/queue fails, the endpoint returns 503 (note the possibility of an orphaned record if the queue write fails; operational reconciliation must include a key scan). No automatic referral.
- Redis `INCR` with 1-hour TTL provides abuse throttling; do not claim it is a comprehensive anti-spam product. The hash uses an IP-derived fingerprint. It should be strengthened with an operator-owned secret for production, since a static salt is susceptible to dictionary reconstruction; preferably use an HMAC keyed by an environment secret.
- Optionally sends a reference-only Resend notification. If it fails, a separate Redis failure queue is written; notification failure never deletes the enquiry. The error queue itself must be monitored by the operator. If recording delivery failure itself fails, the stored enquiry remains in the primary queue but the specific notification status might not be preserved.
- The route collects no photos or exact address and no user PII is sent to analytics. No analytics tag is installed.
- No process for forwarding leads is implemented. For a future partner transfer, identify each recipient and obtain fresh affirmative user consent before coding that workflow.

## Organic search content research, 15 December 2026

Reviewed topical search results for `Gartenpflege Abo Zürich`, `Gartenunterhalt Jahresabo Zürich Preise`, `Gartenpflege Abo Küsnacht Meilen`. Sample competitors: [Kourosh Services](https://kouroshservices.ch/gartenunterhalt-zuerich/), [Gartenwerk Hennig](https://www.gartenwerk-hennig.ch/gartenpflege-zuerich), [Werthmüller Gartenbau Küsnacht](https://wmgb.ch/gartenbau-kuesnacht/), [Offrendo 2026 cost guide](https://offrendo.ch/de/ratgeber/gartenunterhalt-kosten), [Eric Kilcher](https://meingarten-abo.ch/). Pattern: many broad garden-service and Zurich-area service pages; cost articles give loose price ranges. Opportunity: practical **private-garden** season-by-season example, clear inclusions/exclusions, data needed for an actual quote and a candid distinction between referral and direct operation. Results are not a search-volume estimate. No municipality landing pages or invented local coverage.

## Browser tests

`npm run test:browser` exercises mobile Chromium required-field validation, mocked submission success/failure, and real endpoint rejection when unconfigured. The mocks do not establish actual storage or email delivery; a real staging integration test remains required prior to launch.

Set `RATE_LIMIT_SECRET` to a securely generated independent secret before enabling submissions. The server uses this as the HMAC key for the abuse-throttling fingerprint.
