# Gartenpflege Abo Zürich

Swiss Standard German Astro and TypeScript website for an independent Zürich garden-care enquiry project. It is not a gardening company. This repository does not create partner relationships or promise work.

## Develop and verify

```sh
npm install
npm run check
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

The Vercel adapter runs the Astro project on the server. CI runs on Node 22. No custom Vercel environment variables, private credentials, Redis, or paid external add-ons are needed. Verify the selected Vercel team's existing plan permits commercial use before deploying.

Pages: `/`, `/leistungen/`, `/kosten/`, `/offerte/`, `/datenschutz/`, `/impressum/`; `POST /api/enquiry/`; `/robots.txt`; production-only `/sitemap.xml` and `/llms.txt`.

## Production setup

1. Confirm the legal operator's public name and an actual retention policy and deletion process. Review applicable operator disclosures, the privacy notice and whether the existing form alone is suitable for public contact and privacy-rights requests. Do not add private notification or operator contact details to this public repo. Leave `release.legalReviewApproved` false until the form-only setup is confirmed suitable; if required disclosures or contact options conflict with this setup, pause and resolve that before launching.
2. Deploy the bound [Apps Script backend](apps-script/README.md) and verify it with a clearly labelled synthetic request. Confirm the row, reference, Gmail receipt and email status. Put its public, non-secret `/exec` URL into `src/lib/production.ts`; never put a credential in that file. The Apps Script access setting is Anyone; basic validation, rate limits and duplicate protection are not strong endpoint authentication. A fixed global throttle can also affect legitimate users after bursts. Monitor quotas and the sheet's failed notification status.
3. If GA4 is enabled, use only this site's measurement ID. Turn off Enhanced Measurement for the web stream so it cannot send a duplicate page view, capture a form, or read link details. Mark `generate_lead` as a key event. Site tracking requires opt-in and sends only explicit events with sanitised page location and no enquiry fields or reference. Record applicable Google Analytics retention and transfer details in the production notice.
4. On the validated production path only, set `release.launchApproved` in `src/lib/production.ts` after the legal review, operator name, retention, and storage and notification functionality have been checked. Leave it false when requirements are missing. HTTP preview hosts remain noindex and do not accept enquiries even when code is approved. For staging UI tests use the browser fixtures; they do not write customer data.
5. In Vercel, connect apex plus www and use the indicated Hostpoint DNS records without editing unrelated records. The apex is canonical and the configured www redirect is permanent. Validate HTTP-to-HTTPS, both domains, correct deployment, valid certificate and all pages.
6. Verify the real custom-domain enquiry through storage, notification delivery and consent-gated analytics on production. Archive the test row, then verify Search Console ownership, production canonicals, crawler directives and `https://gartenpflege-abo-zuerich.ch/sitemap.xml`. Never submit preview URLs.

A request is only confirmed after the Google backend confirms storage. A timed-out response can leave a stored record; an exact retry returns the original reference and does not fire a second lead event. No customer data is automatically shared with gardening firms. The application does not use analytics on previews. Vercel Hosting and Google Apps Script service limits still apply.

## Organic search content research, 15 December 2026

Reviewed topical search results for `Gartenpflege Abo Zürich`, `Gartenunterhalt Jahresabo Zürich Preise`, `Gartenpflege Abo Küsnacht Meilen`. Sample competitors: [Kourosh Services](https://kouroshservices.ch/gartenunterhalt-zuerich/), [Gartenwerk Hennig](https://www.gartenwerk-hennig.ch/gartenpflege-zuerich), [Werthmüller Gartenbau Küsnacht](https://wmgb.ch/gartenbau-kuesnacht/), [Offrendo 2026 cost guide](https://offrendo.ch/de/ratgeber/gartenunterhalt-kosten), [Eric Kilcher](https://meingarten-abo.ch/). Pattern: many broad garden-service and Zurich-area service pages; cost articles give loose price ranges. Opportunity: practical **private-garden** season-by-season example, clear inclusions/exclusions, data needed for an actual quote and a candid distinction between referral and direct operation. Results are not a search-volume estimate. No municipality landing pages or invented local coverage.
