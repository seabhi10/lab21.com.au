# Lab21 enquiry Worker

This Worker receives the Lab21 homepage enquiry form and emails it through Resend. It is separate from the static site. Do not deploy it from this redesign pull request.

## Endpoint

The homepage form posts to `https://lab21-enquiry.abhishek-joseph.workers.dev/`. That URL is a placeholder until the Worker is deployed. Change it in one place on the form: the `action` and `data-endpoint` attributes in `index.html`.

## Setup

1. In `worker/`, run `npx wrangler deploy` only when you intend to publish the Worker.
2. Set secrets, never commit them:
   - `npx wrangler secret put RESEND_API_KEY`
   - `npx wrangler secret put TO_EMAIL` — Abhishek's Gmail
3. From address: `Lab21 Enquiries <enquiries@lab21.com.au>`. Resend already has lab21.com.au DKIM records.
4. CORS allows `https://lab21.com.au` and `https://www.lab21.com.au` only.

## Behaviour

- `POST /` accepts JSON or `application/x-www-form-urlencoded`.
- JSON responses: `200 {ok:true}`, `400 {ok:false, errors:{field:msg}}`, `429`, or `500` with a generic message.
- Form-encoded posts return a plain HTML page with a link back to lab21.com.au.
- Required fields: name, email, service, message. Business name and website are optional. There is no budget field.
- A filled honeypot returns a fake success and does not send.
- A start timestamp under 3 seconds old is rejected. A missing timestamp is allowed so the form still works without JavaScript.
- Rate limit: 5 requests per IP every 10 minutes, in memory, unless `ENQUIRY_RATE_LIMIT` is bound. The in-memory limit is per Worker isolate, so it is not a global lock. A Cloudflare rate-limit binding is approximate and applies per location.

## Tests

```bash
node worker/test.mjs
```

The test script calls the Worker handler directly and mocks Resend. It does not send real email.
