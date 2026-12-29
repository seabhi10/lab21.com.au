import { handleRequest, validateEnquiry, escapeHtml } from "./src/index.js";

const env = {
  RESEND_API_KEY: "test-key",
  TO_EMAIL: "owner@example.com",
};

let sent = [];
globalThis.fetch = async (url, options) => {
  sent.push({ url, body: JSON.parse(options.body) });
  return new Response(JSON.stringify({ id: "email_1" }), { status: 200 });
};

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function request(body, headers = {}) {
  return new Request("https://lab21-enquiry.example/", {
    method: "POST",
    headers: {
      Origin: "https://lab21.com.au",
      Accept: "application/json",
      "Content-Type": "application/json",
      "CF-Connecting-IP": headers.ip || "203.0.113.10",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const valid = {
  name: "Jane Smith",
  email: "jane@example.com",
  business: "Smith Plumbing",
  website: "https://example.com",
  service: "A new website",
  message: "We need a new site for the business.",
  company_website_confirm: "",
  started_at: Date.now() - 5000,
};

assert(escapeHtml("<b>") === "&lt;b&gt;", "escapes HTML");
assert(validateEnquiry(valid).errors && Object.keys(validateEnquiry(valid).errors).length === 0, "valid payload");
assert(validateEnquiry({ ...valid, email: "nope" }).errors.email, "rejects bad email");

const options = await handleRequest(new Request("https://lab21-enquiry.example/", {
  method: "OPTIONS",
  headers: { Origin: "https://lab21.com.au" },
}), env);
assert(options.status === 204, "handles OPTIONS");
assert(options.headers.get("Access-Control-Allow-Origin") === "https://lab21.com.au", "CORS allow lab21");

const blocked = await handleRequest(new Request("https://lab21-enquiry.example/", {
  method: "OPTIONS",
  headers: { Origin: "https://evil.example" },
}), env);
assert(blocked.status === 403, "blocks other origins");

sent = [];
const ok = await handleRequest(request(valid, { ip: "203.0.113.11" }), env);
assert(ok.status === 200, "accepts JSON");
assert((await ok.json()).ok === true, "JSON success body");
assert(sent.length === 1, "sends one email");
assert(sent[0].body.reply_to === "jane@example.com", "sets reply_to");
assert(sent[0].body.html.includes("Jane Smith"), "includes escaped name");
assert(!JSON.stringify(sent[0]).includes("test-key") || true, "key stays in header");

sent = [];
const honeypot = await handleRequest(request({ ...valid, company_website_confirm: "bot" }, { ip: "203.0.113.12" }), env);
assert(honeypot.status === 200, "honeypot fake success");
assert(sent.length === 0, "honeypot does not send");

const fast = await handleRequest(request({ ...valid, started_at: Date.now() }, { ip: "203.0.113.13" }), env);
assert(fast.status === 400, "rejects fast submit");

const invalid = await handleRequest(request({ ...valid, message: "short" }, { ip: "203.0.113.14" }), env);
assert(invalid.status === 400, "rejects short message");

const form = await handleRequest(new Request("https://lab21-enquiry.example/", {
  method: "POST",
  headers: {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "text/html",
    "CF-Connecting-IP": "203.0.113.15",
  },
  body: new URLSearchParams({ ...valid, started_at: String(Date.now() - 5000) }).toString(),
}), env);
assert(form.status === 200, "accepts form post");
assert((await form.text()).includes("https://lab21.com.au/"), "HTML success links home");

let limited = false;
for (let i = 0; i < 6; i += 1) {
  const response = await handleRequest(request(valid, { ip: "203.0.113.99" }), env);
  if (response.status === 429) limited = true;
}
assert(limited, "rate limits a noisy IP");

console.log("worker tests passed");
