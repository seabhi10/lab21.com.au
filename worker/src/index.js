const ALLOWED_ORIGINS = new Set([
  "https://lab21.com.au",
  "https://www.lab21.com.au",
]);

const ALLOWED_REFERER_PREFIXES = [
  "https://lab21.com.au/",
  "https://www.lab21.com.au/",
];

const SERVICES = new Set([
  "A new website",
  "Ongoing care",
  "A consistent look",
  "Not sure yet",
  "Privacy request",
]);

const MIN_FILL_MS = 3000;
export const LEGACY_FORM_UNTIL = Date.parse("2027-01-12T00:00:00+11:00");
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 60 * 1000;
const DAILY_CAP = 50;
const MAX_BODY_BYTES = 32 * 1024;
const memoryHits = new Map();
const dropCounts = { honeypot: 0, too_fast: 0 };

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};

const HTML_CSP = "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function stripHeaderBreaks(value) {
  return String(value).replace(/[\r\n]+/g, " ").trim();
}

export function isValidEmail(value) {
  if (typeof value !== "string") return false;
  if (value.length === 0 || value.length > 200) return false;
  if (/[\s,;<>"'`]/.test(value)) return false;
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code < 32 || code === 127) return false;
  }
  return /^[A-Za-z0-9.!#$%&'*+/=?^_{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/.test(value);
}

export function isValidPhone(value) {
  if (typeof value !== "string") return false;
  const phone = value.trim();
  if (!phone || phone.length > 30) return false;
  if (!/^\+?[0-9 ().\-\u00A0]+$/.test(phone)) return false;
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15;
}

export function isAllowedWebsite(value) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function asString(value) {
  return typeof value === "string" ? value : null;
}

export function validateEnquiry(input, now = Date.now()) {
  const errors = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {
      errors: { form: "Send a JSON or form enquiry." },
      honeypotFilled: false,
      tooFast: false,
      data: null,
    };
  }

  const fields = ["name", "email", "phone", "form_version", "business", "website", "service", "message", "company_website_confirm", "page"];
  for (const field of fields) {
    if (input[field] != null && typeof input[field] !== "string") {
      errors[field] = "Use plain text for this field.";
    }
  }
  if (input.started_at != null && typeof input.started_at !== "string" && typeof input.started_at !== "number") {
    errors.started_at = "Use a plain start time.";
  }

  const name = (asString(input.name) || "").trim();
  const email = stripHeaderBreaks(asString(input.email) || "");
  const phone = (asString(input.phone) || "").trim();
  const business = (asString(input.business) || "").trim();
  const website = (asString(input.website) || "").trim();
  const service = (asString(input.service) || "").trim();
  const message = (asString(input.message) || "").trim();
  const honeypot = (asString(input.company_website_confirm) || "").trim();
  const startedAt = Number(input.started_at);

  if (!errors.name) {
    if (!name) errors.name = "Enter your name.";
    else if (name.length > 100) errors.name = "Use 100 characters or fewer.";
  }

  if (!errors.email) {
    if (!email) errors.email = "Enter your email.";
    else if (!isValidEmail(email)) errors.email = "Enter an email address Lab21 can reply to.";
  }

  const phoneAbsent = input.phone == null;
  const formVersionAbsent = input.form_version == null;
  const legacyForm = phoneAbsent && formVersionAbsent && now < LEGACY_FORM_UNTIL;

  if (!errors.phone) {
    const phoneOptional = service === "Privacy request" || legacyForm;
    if (!phone) {
      if (!phoneOptional) errors.phone = "Enter your phone number.";
    } else if (!isValidPhone(asString(input.phone) || "")) {
      errors.phone = "Enter a phone number Lab21 can call.";
    }
  }

  if (!errors.business && business.length > 120) errors.business = "Use 120 characters or fewer.";
  if (!errors.website) {
    if (website.length > 200) errors.website = "Use 200 characters or fewer.";
    else if (!isAllowedWebsite(website)) errors.website = "Use a website address that starts with http:// or https://.";
  }

  if (!errors.service) {
    if (!service) errors.service = "Choose what you need.";
    else if (!SERVICES.has(service)) errors.service = "Choose one of the listed options.";
  }

  if (!errors.message) {
    if (!message) errors.message = "Tell Lab21 a little about the website.";
    else if (message.length < 10) errors.message = "Use at least 10 characters.";
    else if (message.length > 3000) errors.message = "Use 3000 characters or fewer.";
  }

  return {
    errors,
    honeypotFilled: honeypot.length > 0,
    tooFast: Number.isFinite(startedAt) && now - startedAt < MIN_FILL_MS,
    data: { name, email, phone, business, website, service, message, legacyForm },
  };
}

function corsHeaders(origin) {
  const headers = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
    ...SECURITY_HEADERS,
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function mediaType(request) {
  return (request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
}

function wantsHtml(request, contentType) {
  if (contentType === "application/x-www-form-urlencoded") return true;
  const accept = request.headers.get("Accept") || "";
  return accept.includes("text/html") && !accept.includes("application/json");
}

function htmlPage(title, body, status) {
  const html = `<!DOCTYPE html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${HTML_CSP}">
<title>${escapeHtml(title)} — Lab21</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;1,9..144,500&family=Outfit:wght@300;400;500;600&display=swap" rel="stylesheet">
<style>
  body { margin: 0; font-family: Outfit, "Segoe UI", sans-serif; background: #f3eee6; color: #12171c; }
  main { max-width: 40rem; margin: 0 auto; padding: 4rem 1.25rem; }
  h1 { font-family: Fraunces, Georgia, serif; font-weight: 500; }
  a { color: #12171c; }
  ul { padding-left: 1.2rem; }
</style>
</head>
<body>
<main>
<h1>${escapeHtml(title)}</h1>
${body}
<p><a href="https://lab21.com.au/">Back to lab21.com.au</a></p>
</main>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": HTML_CSP,
      ...SECURITY_HEADERS,
    },
  });
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(origin),
    },
  });
}

function requestAllowed(request) {
  const origin = request.headers.get("Origin") || "";
  if (origin) return ALLOWED_ORIGINS.has(origin);
  const referer = request.headers.get("Referer") || "";
  return ALLOWED_REFERER_PREFIXES.some((prefix) => referer.startsWith(prefix));
}

function clientIp(request) {
  return request.headers.get("CF-Connecting-IP") || "unknown";
}

function memoryLimited(ip) {
  const now = Date.now();
  const recent = (memoryHits.get(ip) || []).filter((stamp) => now - stamp < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    memoryHits.set(ip, recent);
    return true;
  }
  recent.push(now);
  memoryHits.set(ip, recent);
  return false;
}

function logCode(code) {
  console.log(JSON.stringify({ code }));
}

function countDrop(kind) {
  dropCounts[kind] += 1;
  console.log(JSON.stringify({ code: kind === "honeypot" ? "honeypot_drop" : "too_fast_drop", count: dropCounts[kind] }));
}

async function readLimitedText(request) {
  const reader = request.body ? request.body.getReader() : null;
  if (!reader) return "";
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      try { await reader.cancel(); } catch { /* ignore cancel errors */ }
      const error = new Error("too-large");
      error.status = 413;
      throw error;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

async function readBody(request) {
  const contentType = mediaType(request);
  if (contentType !== "application/json" && contentType !== "application/x-www-form-urlencoded") {
    const error = new Error("unsupported");
    error.status = 415;
    throw error;
  }
  const text = await readLimitedText(request);
  if (contentType === "application/json") {
    return { contentType, data: text ? JSON.parse(text) : {} };
  }
  const params = new URLSearchParams(text);
  const data = {};
  for (const [key, value] of params.entries()) data[key] = String(value);
  return { contentType, data };
}

async function dailyCapReached(env) {
  if (!env.ENQUIRY_DAILY) return false;
  const key = `sends:${new Date().toISOString().slice(0, 10)}`;
  const current = Number(await env.ENQUIRY_DAILY.get(key) || "0");
  return current >= DAILY_CAP;
}

async function recordDailySend(env) {
  if (!env.ENQUIRY_DAILY) return;
  const key = `sends:${new Date().toISOString().slice(0, 10)}`;
  const current = Number(await env.ENQUIRY_DAILY.get(key) || "0");
  await env.ENQUIRY_DAILY.put(key, String(current + 1), { expirationTtl: 60 * 60 * 48 });
}

async function sendEmail(env, data) {
  const to = stripHeaderBreaks(env.TO_EMAIL || "");
  const key = env.RESEND_API_KEY;
  if (!to || !key) throw new Error("missing-config");

  const replyTo = stripHeaderBreaks(data.email);
  const rows = [
    ["Name", data.name],
    ["Reply-to (unverified, supplied by the visitor)", replyTo],
    ["Phone", data.phone || (data.legacyForm ? "Not provided (older form)" : "—")],
    ["Business", data.business || "—"],
    ["Website", data.website || "—"],
    ["Need", data.service],
    ["Message", data.message],
  ];
  const html = `<p>A new Lab21 enquiry.</p><table>${rows
    .map(([label, value]) => `<tr><th align="left">${escapeHtml(label)}</th><td>${escapeHtml(value).replace(/\n/g, "<br>")}</td></tr>`)
    .join("")}</table>`;
  const text = rows.map(([label, value]) => `${label}: ${value}`).join("\n");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "Lab21 Enquiries <enquiries@lab21.com.au>",
      to: [to],
      reply_to: replyTo,
      subject: stripHeaderBreaks("Lab21 enquiry"),
      html,
      text,
    }),
  });
  if (!response.ok) throw new Error("send-failed");
}

async function handleRequestInner(request, env) {
  const origin = request.headers.get("Origin") || "";
  const url = new URL(request.url);

  if (request.method === "OPTIONS") {
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return new Response(null, { status: 403, headers: corsHeaders(origin) });
    }
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (request.method !== "POST" || (url.pathname !== "/" && url.pathname !== "")) {
    return json({ ok: false, error: "Not found." }, 404, origin);
  }

  if (!requestAllowed(request)) {
    logCode("origin_rejected");
    return json({ ok: false, error: "Origin not allowed." }, 403, origin);
  }

  let parsed;
  try {
    parsed = await readBody(request);
  } catch (error) {
    if (error && error.status === 413) {
      return json({ ok: false, error: "Please try again in a moment." }, 413, origin);
    }
    if (error && error.status === 415) {
      return json({ ok: false, error: "Send a JSON or form enquiry." }, 415, origin);
    }
    return json({ ok: false, error: "Send a JSON or form enquiry." }, 400, origin);
  }

  const html = wantsHtml(request, parsed.contentType);
  const checked = validateEnquiry(parsed.data || {}, Date.now());

  if (checked.honeypotFilled) {
    countDrop("honeypot");
    return html
      ? htmlPage("Thank you", "<p>Your enquiry has been sent.</p>", 200)
      : json({ ok: true }, 200, origin);
  }

  if (checked.tooFast) {
    countDrop("too_fast");
    return html
      ? htmlPage("Please try again", "<p>Please try again in a moment.</p>", 400)
      : json({ ok: false, errors: { form: "Please try again in a moment." } }, 400, origin);
  }

  if (Object.keys(checked.errors).length) {
    const items = Object.values(checked.errors).map((message) => `<li>${escapeHtml(message)}</li>`).join("");
    return html
      ? htmlPage("Please check the form", `<p>Please check the enquiry and try again.</p><ul>${items}</ul>`, 400)
      : json({ ok: false, errors: checked.errors }, 400, origin);
  }

  const ip = clientIp(request);
  const localDev = env.ENQUIRY_LOCAL_DEV === "true" || env.ENQUIRY_LOCAL_DEV === "1";
  if (!env.ENQUIRY_RATE_LIMIT || !env.ENQUIRY_DAILY) {
    if (!localDev) {
      logCode("config_missing");
      return html
        ? htmlPage("Please try again", "<p>Please try again in a moment.</p>", 500)
        : json({ ok: false, error: "Please try again in a moment." }, 500, origin);
    }
  }

  if (env.ENQUIRY_RATE_LIMIT) {
    const result = await env.ENQUIRY_RATE_LIMIT.limit({ key: ip });
    if (!result.success) {
      logCode("rate_limited");
      return html
        ? htmlPage("Please wait", "<p>Too many attempts. Please wait a little and try again.</p>", 429)
        : json({ ok: false, error: "Too many attempts. Please wait a little and try again." }, 429, origin);
    }
  } else if (localDev && memoryLimited(ip)) {
    logCode("rate_limited");
    return html
      ? htmlPage("Please wait", "<p>Too many attempts. Please wait a little and try again.</p>", 429)
      : json({ ok: false, error: "Too many attempts. Please wait a little and try again." }, 429, origin);
  }

  if (env.ENQUIRY_DAILY && await dailyCapReached(env)) {
    logCode("rate_limited");
    return html
      ? htmlPage("Please wait", "<p>Too many attempts. Please wait a little and try again.</p>", 429)
      : json({ ok: false, error: "Too many attempts. Please wait a little and try again." }, 429, origin);
  }

  try {
    await sendEmail(env, checked.data);
  } catch {
    logCode("send_failed");
    return html
      ? htmlPage("Please try again", "<p>Please try again in a moment.</p>", 500)
      : json({ ok: false, error: "Please try again in a moment." }, 500, origin);
  }

  try {
    await recordDailySend(env);
  } catch {
    logCode("daily_write_failed");
  }

  return html
    ? htmlPage("Thank you", "<p>Your enquiry has been sent.</p>", 200)
    : json({ ok: true }, 200, origin);
}

export async function handleRequest(request, env) {
  try {
    return await handleRequestInner(request, env || {});
  } catch {
    logCode("send_failed");
    const origin = request.headers.get("Origin") || "";
    return json({ ok: false, error: "Please try again in a moment." }, 500, origin);
  }
}

export default {
  fetch(request, env) {
    return handleRequest(request, env);
  },
};
