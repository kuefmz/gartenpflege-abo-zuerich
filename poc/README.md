# GitHub Pages proof of concept

This branch builds a separate static demonstration for the custom apex
`https://gartenpflege-abo-zuerich.ch` with no customer intake. It does not
replace the production Astro integration in PR #1. No DNS or Search Console
settings are part of this branch. Do not submit the POC for indexing.

```sh
npm ci
node scripts/build-pages-poc.mjs
```

The build copies only presentation files, builds exactly six pages, then
checks the generated artifact for apex canonical URLs, noindex metadata,
robots exclusion, absence of public contact details and no customer form or
local backend route. The demo action sends one fixed public marker to the Apps
Script endpoint, which must be separately updated on the Google side with
this branch's synthetic test support. Do not deploy while that path is unverified. GA4 loads only on the exact HTTPS apex after opt-in; the
synthetic event is `poc_test_submit`, not `generate_lead`; no reference or contact details are sent to GA4. The demo
submission UI must not indicate success unless it can read and validate a
real Apps Script response.

## Deploy after approval

1. In Settings → Pages, set Source to **GitHub Actions**.
2. In Settings → Environments, ensure the `github-pages` environment permits
   deployment from exactly the `poc/github-pages` branch (add the branch
   to the selected deployment rules while keeping any existing restrictions).
3. The deploy job stays off unless the repository **Actions variable**
   `PAGES_POC_ENABLED` is `true`. Only set it after approval to publish.
   Trigger a fresh push to `poc/github-pages` (an empty commit is sufficient);
   no merge is needed. Re-run alone may reuse job decisions made before the
   variable was set.
4. Configure the existing custom apex in GitHub Pages settings and set DNS
   with the registrar separately. This build uses root-relative assets and
   links intentionally for the custom apex; the project subdirectory URL on
   `github.io` is not the target. Verify the apex over HTTPS after DNS changes.
5. Keep noindex in place and do not submit a sitemap or indexing request.

Index prevention on a public demo is not access control: do not use the
demo to transmit or display private information.
