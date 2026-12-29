# Lab21 enquiry Worker

This Worker receives the Lab21 homepage enquiry form and emails it through Resend. It is separate from the static site. Deploy this Worker before publishing the site that sends a phone number.

## Endpoint

The Worker is deployed at `https://lab21-enquiry.abhishek-joseph.workers.dev/`. That URL is the live endpoint, not a placeholder. The homepage form already posts there through the `action` and `data-endpoint` attributes in `index.html`. If that URL ever changes, update those attributes and the Content Security Policy `connect-src` and `form-action` values in `index.html`.

## Setup

1. The `ENQUIRY_DAILY` KV namespace ID in `worker/wrangler.toml` is `1ef9b6a392734d5ea8267491733a47ee`.
2. Keep `[[ratelimits]]` `namespace_id = "1001"`. The binding name stays `ENQUIRY_RATE_LIMIT`. It allows 5 requests per 60 seconds, keyed in the Worker on `CF-Connecting-IP`.
3. Deploys of `lab21-enquiry` must preserve the existing bindings and secrets. Do not replace `ENQUIRY_DAILY`, `ENQUIRY_RATE_LIMIT`, `RESEND_API_KEY` or `TO_EMAIL` with placeholders.
4. Secrets are set on the deployed Worker and must never be committed:
   - `npx wrangler secret put RESEND_API_KEY`
   - `npx wrangler secret put TO_EMAIL` — Abhishek's Gmail
5. From address: `Lab21 Enquiries <enquiries@lab21.com.au>`. Resend already has lab21.com.au DKIM records.
6. CORS and Origin checks allow `https://lab21.com.au` and `https://www.lab21.com.au` only. A missing Origin is accepted only when Referer starts with one of those sites.

## Behaviour

- `POST /` accepts only `application/json` or `application/x-www-form-urlencoded`. Other types, including multipart, return 415.
- The request body is capped at 32 KB while it is read.
- JSON responses: `200 {ok:true}`, `400 {ok:false, errors:{field:msg}}`, `403`, `413`, `415`, `429`, or `500` with a generic message.
- Form-encoded posts return a plain HTML page with a link back to lab21.com.au.
- Required fields: name, email, service, message. Phone is required unless the service is `Privacy request`. Business name and website are optional. Website must be empty or an `http://` or `https://` URL. There is no budget field.
- Phone, when present, must be a string of at most 30 characters, using only digits, spaces, non-breaking spaces, `+`, `(`, `)`, `-` and `.`, with `+` only at the start, and 8 to 15 digits. Empty phone returns "Enter your phone number." An invalid phone returns "Enter a phone number Lab21 can call." A privacy request may omit the phone; the email then shows `—`.
- The updated Worker is deployed before the site. Until `LEGACY_FORM_UNTIL` (`2027-01-12T00:00:00+11:00`), a request with neither `phone` nor `form_version` is treated as the older form: only the empty-phone error is skipped, and the email shows `Phone: Not provided (older form)`. An empty phone, or `form_version` without a phone, is still rejected unless the service is `Privacy request`. After the cutoff, a missing phone is rejected unless the service is `Privacy request`. If release slips near 12 January 2027, move the cutoff.
- Email must be one plain address. Commas, semicolons, angle brackets, quotes, spaces and control characters are rejected.
- A filled honeypot returns a fake success and does not send.
- The start-timestamp check is a weak signal only. A timestamp under 3 seconds old is rejected. A missing timestamp is allowed so the form still works without JavaScript.
- Per-IP rate limit: the Cloudflare binding allows 5 requests per 60 seconds. That binding is approximate and applies per location. Production fails closed if `ENQUIRY_RATE_LIMIT` or `ENQUIRY_DAILY` is missing: the Worker does not send and returns a generic 500.
- Local development only: set `ENQUIRY_LOCAL_DEV=true` in `.dev.vars` if you need the in-memory limit of 5 requests per IP every 60 seconds. Do not put that variable in `wrangler.toml`. The in-memory limit is per isolate, so it is not a global lock.
- Daily cap: `ENQUIRY_DAILY` stores a counter keyed by UTC date, with a cap of 50 sends a day. KV is eventually consistent, so the cap is approximate. If the counter write fails after a successful send, the Worker still returns success and logs `daily_write_failed`.
- Logs contain generic codes only, such as `send_failed`, `rate_limited`, `config_missing`, `daily_write_failed`, `honeypot_drop` and `too_fast_drop`. Enquiry content is never logged.

## Tests

```bash
node worker/test.mjs
```

The test script calls the Worker handler directly and mocks Resend, the rate-limit binding and KV. It does not send real email.
