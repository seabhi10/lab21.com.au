import { handleRequest, validateEnquiry, escapeHtml, isValidEmail, isValidPhone, isAllowedWebsite } from "./src/index.js";

const LEGACY_FORM_UNTIL = Date.parse("2027-01-12T00:00:00+11:00");
const BEFORE_CUTOFF = LEGACY_FORM_UNTIL - 1;
const AT_CUTOFF = LEGACY_FORM_UNTIL;
const realNow = Date.now;
function setNow(ms) {
  Date.now = () => ms;
}
setNow(BEFORE_CUTOFF);

const store = new Map();
const env = {
  RESEND_API_KEY: "test-key",
  TO_EMAIL: "owner@example.com",
  ENQUIRY_RATE_LIMIT: {
    async limit() { return { success: true }; },
  },
  ENQUIRY_DAILY: {
    async get(key) { return store.get(key) || null; },
    async put(key, value) { store.set(key, value); },
  },
};

let sent = [];
const logs = [];
const originalLog = console.log;
console.log = (...args) => { logs.push(args.join(" ")); };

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
  phone: "0412 345 678",
  form_version: "2",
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
assert(!isValidEmail("jane@example.com, other@example.com"), "rejects comma emails");
assert(!isValidEmail("Jane <jane@example.com>"), "rejects angle brackets");
assert(!isValidEmail("jane @example.com"), "rejects spaces");
assert(!isValidEmail("jane@example.com;"), "rejects semicolons");
assert(isAllowedWebsite(""), "allows empty website");
assert(isAllowedWebsite("https://example.com"), "allows https website");
assert(!isAllowedWebsite("javascript:alert(1)"), "rejects non-http website");
assert(validateEnquiry({ ...valid, name: 12 }).errors.name, "rejects non-string fields");
assert(isValidPhone("0412 345 678"), "accepts an Australian mobile");
assert(isValidPhone("(02) 9876 5432"), "accepts an Australian landline");
assert(isValidPhone("+61 412 345 678"), "accepts an international number");
assert(isValidPhone("0412\u00A0345\u00A0678"), "accepts non-breaking spaces");
assert(!isValidPhone(""), "rejects an empty phone");
assert(!isValidPhone("0412 345 67a"), "rejects letters in a phone");
assert(!isValidPhone("61+412345678"), "rejects a plus that is not at the start");
assert(!isValidPhone("1234567"), "rejects fewer than 8 digits");
assert(!isValidPhone("1234567890123456"), "rejects more than 15 digits");
assert(validateEnquiry({ ...valid, phone: "" }).errors.phone === "Enter your phone number.", "asks for a missing phone");
assert(validateEnquiry({ ...valid, phone: "call me" }).errors.phone === "Enter a phone number Lab21 can call.", "rejects an invalid phone");
assert(validateEnquiry({ ...valid, phone: 412345678 }).errors.phone, "rejects a non-string phone");
assert(Object.keys(validateEnquiry({ ...valid, service: "Privacy request", phone: "" }).errors).length === 0, "privacy request may omit phone");
assert(validateEnquiry({ ...valid, service: "Privacy request", phone: "call me" }).errors.phone === "Enter a phone number Lab21 can call.", "privacy request still validates a filled phone");
assert(validateEnquiry({ ...valid, service: "Not sure yet", phone: "" }).errors.phone === "Enter your phone number.", "other services still require phone");

const legacyPayload = { ...valid };
delete legacyPayload.phone;
delete legacyPayload.form_version;
assert(Object.keys(validateEnquiry(legacyPayload, BEFORE_CUTOFF).errors).length === 0, "legacy form without phone is accepted before the cutoff");
assert(validateEnquiry(legacyPayload, AT_CUTOFF).errors.phone === "Enter your phone number.", "legacy form without phone is rejected at the cutoff");
assert(validateEnquiry({ ...legacyPayload, form_version: "2" }, BEFORE_CUTOFF).errors.phone === "Enter your phone number.", "form_version without phone is rejected");
assert(validateEnquiry({ ...valid, phone: "" }, BEFORE_CUTOFF).errors.phone === "Enter your phone number.", "empty phone is rejected even before the cutoff");

const options = await handleRequest(new Request("https://lab21-enquiry.example/", {
  method: "OPTIONS",
  headers: { Origin: "https://lab21.com.au" },
}), env);
assert(options.status === 204, "handles OPTIONS");
assert(options.headers.get("Access-Control-Allow-Origin") === "https://lab21.com.au", "CORS allow lab21");
assert(options.headers.get("X-Content-Type-Options") === "nosniff", "sets nosniff");

const blocked = await handleRequest(new Request("https://lab21-enquiry.example/", {
  method: "OPTIONS",
  headers: { Origin: "https://evil.example" },
}), env);
assert(blocked.status === 403, "blocks other origins");

const missingOrigin = await handleRequest(request(valid, { Origin: "", ip: "203.0.113.21" }), env);
assert(missingOrigin.status === 403, "rejects missing origin and referer");

const refererOk = await handleRequest(request(valid, { Origin: "", Referer: "https://lab21.com.au/#enquire", ip: "203.0.113.22" }), env);
assert(refererOk.status === 200, "allows lab21 referer when origin is missing");

sent = [];
const ok = await handleRequest(request(valid, { ip: "203.0.113.11" }), env);
assert(ok.status === 200, "accepts JSON");
assert((await ok.json()).ok === true, "JSON success body");
assert(sent.length === 1, "sends one email");
assert(sent[0].body.reply_to === "jane@example.com", "sets reply_to");
assert(sent[0].body.html.includes("Reply-to (unverified, supplied by the visitor)"), "labels unverified reply-to");
assert(sent[0].body.html.includes("Jane Smith"), "includes escaped name");
assert(sent[0].body.html.includes(">Phone</th><td>0412 345 678</td>"), "includes the phone row after reply-to");
assert(sent[0].body.text.includes("Phone: 0412 345 678"), "includes the phone in the text email");
assert(sent[0].body.html.indexOf("Reply-to") < sent[0].body.html.indexOf(">Phone</th>"), "puts the phone row after the reply-to row");

sent = [];
const honeypot = await handleRequest(request({ ...valid, company_website_confirm: "bot" }, { ip: "203.0.113.12" }), env);
assert(honeypot.status === 200, "honeypot fake success");
assert(sent.length === 0, "honeypot does not send");
assert(logs.some((line) => line.includes("honeypot_drop") && !line.includes("bot")), "honeypot logs a generic counter");

const fast = await handleRequest(request({ ...valid, started_at: Date.now() }, { ip: "203.0.113.13" }), env);
assert(fast.status === 400, "rejects fast submit");
assert(logs.some((line) => line.includes("too_fast_drop")), "too-fast logs a generic counter");

const invalid = await handleRequest(request({ ...valid, message: "short" }, { ip: "203.0.113.14" }), env);
assert(invalid.status === 400, "rejects short message");

setNow(BEFORE_CUTOFF);
const missingPhone = await handleRequest(request({ ...valid, phone: "" }, { ip: "203.0.113.17" }), env);
assert(missingPhone.status === 400, "rejects an empty phone");
assert((await missingPhone.json()).errors.phone === "Enter your phone number.", "empty phone uses the empty error");

const versionWithoutPhone = { ...valid };
delete versionWithoutPhone.phone;
const versionedMissing = await handleRequest(request(versionWithoutPhone, { ip: "203.0.113.25" }), env);
assert(versionedMissing.status === 400, "rejects form_version with no phone");
assert((await versionedMissing.json()).errors.phone === "Enter your phone number.", "form_version without phone uses the empty error");

sent = [];
const legacyJson = await handleRequest(request(legacyPayload, { ip: "203.0.113.26" }), env);
assert(legacyJson.status === 200, "accepts a legacy JSON form before the cutoff");
assert(sent.length === 1, "sends a legacy JSON enquiry");
assert(sent[0].body.html.includes(">Phone</th><td>Not provided (older form)</td>"), "labels a legacy phone in the HTML email");
assert(sent[0].body.text.includes("Phone: Not provided (older form)"), "labels a legacy phone in the text email");

const legacyShort = await handleRequest(request({ ...legacyPayload, message: "short" }, { ip: "203.0.113.27" }), env);
assert(legacyShort.status === 400, "legacy requests still reject a short message");

sent = [];
const legacyForm = await handleRequest(new Request("https://lab21-enquiry.example/", {
  method: "POST",
  headers: {
    Origin: "https://lab21.com.au",
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "text/html",
    "CF-Connecting-IP": "203.0.113.28",
  },
  body: new URLSearchParams(legacyPayload).toString(),
}), env);
assert(legacyForm.status === 200, "accepts a legacy form-encoded post before the cutoff");
assert(sent[0].body.text.includes("Phone: Not provided (older form)"), "labels a legacy form-encoded phone");

const versionedFormBody = { ...valid };
delete versionedFormBody.phone;
const versionedForm = await handleRequest(new Request("https://lab21-enquiry.example/", {
  method: "POST",
  headers: {
    Origin: "https://lab21.com.au",
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "text/html",
    "CF-Connecting-IP": "203.0.113.29",
  },
  body: new URLSearchParams(versionedFormBody).toString(),
}), env);
assert(versionedForm.status === 400, "rejects a form-encoded post with form_version and no phone");

const emptyPhoneForm = await handleRequest(new Request("https://lab21-enquiry.example/", {
  method: "POST",
  headers: {
    Origin: "https://lab21.com.au",
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "text/html",
    "CF-Connecting-IP": "203.0.113.33",
  },
  body: new URLSearchParams({ ...valid, phone: "" }).toString(),
}), env);
assert(emptyPhoneForm.status === 400, "rejects a form-encoded empty phone");
assert((await emptyPhoneForm.text()).includes("Enter your phone number."), "form-encoded empty phone uses the empty error");

setNow(AT_CUTOFF);
const legacyAfter = await handleRequest(request(legacyPayload, { ip: "203.0.113.31" }), env);
assert(legacyAfter.status === 400, "rejects a legacy JSON form at the cutoff");
const legacyFormAfter = await handleRequest(new Request("https://lab21-enquiry.example/", {
  method: "POST",
  headers: {
    Origin: "https://lab21.com.au",
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "text/html",
    "CF-Connecting-IP": "203.0.113.32",
  },
  body: new URLSearchParams(legacyPayload).toString(),
}), env);
assert(legacyFormAfter.status === 400, "rejects a legacy form-encoded post at the cutoff");
setNow(BEFORE_CUTOFF);

const badPhone = await handleRequest(request({ ...valid, phone: "not a phone" }, { ip: "203.0.113.18" }), env);
assert(badPhone.status === 400, "rejects an invalid phone");
assert((await badPhone.json()).errors.phone === "Enter a phone number Lab21 can call.", "invalid phone uses the call error");

sent = [];
const privacyOk = await handleRequest(request({
  ...valid,
  service: "Privacy request",
  phone: "",
  message: "Please delete my earlier enquiry details.",
}, { ip: "203.0.113.19" }), env);
assert(privacyOk.status === 200, "accepts a privacy request without a phone");
assert(sent.length === 1, "sends a privacy request without a phone");
assert(sent[0].body.html.includes(">Phone</th><td>—</td>"), "shows an em dash when phone is empty");
assert(sent[0].body.text.includes("Phone: —"), "shows an em dash in the text email when phone is empty");

const privacyBadPhone = await handleRequest(request({
  ...valid,
  service: "Privacy request",
  phone: "call me",
}, { ip: "203.0.113.24" }), env);
assert(privacyBadPhone.status === 400, "rejects an invalid phone on a privacy request");

const formInvalid = await handleRequest(new Request("https://lab21-enquiry.example/", {
  method: "POST",
  headers: {
    Origin: "https://lab21.com.au",
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "text/html",
    "CF-Connecting-IP": "203.0.113.16",
  },
  body: new URLSearchParams({ ...valid, message: "short", started_at: String(Date.now() - 5000) }).toString(),
}), env);
assert(formInvalid.status === 400, "rejects short form message");
const formInvalidHtml = await formInvalid.text();
assert(formInvalidHtml.includes("Please check the enquiry and try again."), "HTML error page uses plain wording");
assert(formInvalidHtml.includes("Use at least 10 characters."), "HTML error page lists the errors");
assert(!formInvalidHtml.includes("highlighted fields"), "HTML error page does not mention highlights");
assert(formInvalidHtml.includes("fonts.googleapis.com"), "Worker HTML pages load Fraunces and Outfit");

const multipart = await handleRequest(new Request("https://lab21-enquiry.example/", {
  method: "POST",
  headers: {
    Origin: "https://lab21.com.au",
    "Content-Type": "multipart/form-data; boundary=abc",
    Accept: "application/json",
  },
  body: "abc",
}), env);
assert(multipart.status === 415, "rejects multipart");

const huge = await handleRequest(request("x".repeat(33 * 1024), { ip: "203.0.113.23" }), env);
assert(huge.status === 413, "rejects bodies over 32 KB");

const form = await handleRequest(new Request("https://lab21-enquiry.example/", {
  method: "POST",
  headers: {
    Origin: "https://lab21.com.au",
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "text/html",
    "CF-Connecting-IP": "203.0.113.15",
  },
  body: new URLSearchParams({ ...valid, started_at: String(Date.now() - 5000) }).toString(),
}), env);
assert(form.status === 200, "accepts form post");
const formHtml = await form.text();
assert(formHtml.includes("https://lab21.com.au/"), "HTML success links home");
assert(form.headers.get("Content-Security-Policy"), "HTML pages send CSP");
assert(form.headers.get("Referrer-Policy") === "strict-origin-when-cross-origin", "HTML pages send referrer policy");

const missingBindings = await handleRequest(request(valid, { ip: "203.0.113.30" }), {
  RESEND_API_KEY: "test-key",
  TO_EMAIL: "owner@example.com",
});
assert(missingBindings.status === 500, "fails closed when production bindings are missing");
assert(logs.some((line) => line.includes("config_missing")), "missing bindings log a generic code");

const localEnv = {
  RESEND_API_KEY: "test-key",
  TO_EMAIL: "owner@example.com",
  ENQUIRY_LOCAL_DEV: "true",
};
let limited = false;
for (let i = 0; i < 6; i += 1) {
  const response = await handleRequest(request(valid, { ip: "203.0.113.99" }), localEnv);
  if (response.status === 429) limited = true;
}
assert(limited, "rate limits a noisy IP with the in-memory fallback in local dev");

const bindingEnv = {
  ...env,
  ENQUIRY_RATE_LIMIT: {
    async limit({ key }) {
      assert(key === "203.0.113.40", "rate limit key is CF-Connecting-IP");
      return { success: false };
    },
  },
};
const bindingLimited = await handleRequest(request(valid, { ip: "203.0.113.40" }), bindingEnv);
assert(bindingLimited.status === 429, "uses the rate-limit binding when present");

store.set(`sends:${new Date().toISOString().slice(0, 10)}`, "50");
const capped = await handleRequest(request(valid, { ip: "203.0.113.41" }), env);
assert(capped.status === 429, "enforces the daily KV cap");
store.delete(`sends:${new Date().toISOString().slice(0, 10)}`);

sent = [];
const failingKv = {
  ...env,
  ENQUIRY_DAILY: {
    async get() { return "0"; },
    async put() { throw new Error("kv-write"); },
  },
};
const kvWrite = await handleRequest(request(valid, { ip: "203.0.113.42" }), failingKv);
assert(kvWrite.status === 200, "returns success when the daily counter write fails after send");
assert(sent.length === 1, "still sends when the daily counter write fails");
assert(logs.some((line) => line.includes("daily_write_failed") && !line.includes("kv-write")), "logs a generic daily write failure");

assert(!logs.some((line) => line.includes("jane@example.com") || line.includes("We need a new site") || line.includes("0412 345 678")), "logs never include enquiry content");

Date.now = realNow;
console.log = originalLog;
console.log("worker tests passed");
