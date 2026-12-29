const ALLOWED_ORIGINS = new Set([
  "https://lab21.com.au",
  "https://www.lab21.com.au",
]);

const SERVICES = new Set([
  "A new website",
  "Ongoing care",
  "A consistent look",
  "Not sure yet",
]);

const MIN_FILL_MS = 3000;
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const memoryHits = new Map();

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 200;
}

export function validateEnquiry(input) {
  const errors = {};
  const name = String(input.name || "").trim();
  const email = String(input.email || "").trim();
  const business = String(input.business || "").trim();
  const website = String(input.website || "").trim();
  const service = String(input.service || "").trim();
  const message = String(input.message || "").trim();
  const honeypot = String(input.company_website_confirm || "").trim();
  const startedAt = Number(input.started_at);

  if (!name) errors.name = "Enter your name.";
  else if (name.length > 100) errors.name = "Use 100 characters or fewer.";

  if (!email) errors.email = "Enter your email.";
  else if (!isValidEmail(email)) errors.email = "Enter an email address Lab21 can reply to.";

  if (business.length > 120) errors.business = "Use 120 characters or fewer.";
  if (website.length > 200) errors.website = "Use 200 characters or fewer.";

  if (!service) errors.service = "Choose what you need.";
  else if (!SERVICES.has(service)) errors.service = "Choose one of the listed options.";

  if (!message) errors.message = "Tell Lab21 a little about the website.";
  else if (message.length < 10) errors.message = "Use at least 10 characters.";
  else if (message.length > 3000) errors.message = "Use 3000 characters or fewer.";

  return {
    errors,
    honeypotFilled: honeypot.length > 0,
    tooFast: Number.isFinite(startedAt) && Date.now() - startedAt < MIN_FILL_MS,
    data: { name, email, business, website, service, message },
  };
}

function corsHeaders(origin) {
  const headers = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function wantsHtml(request, contentType) {
  if (contentType.includes("application/x-www-form-urlencoded")) return true;
  const accept = request.headers.get("Accept") || "";
  return accept.includes("text/html") && !accept.includes("application/json");
}

function htmlPage(title, body, status) {
  const html = `<!DOCTYPE html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} — Lab21</title>
<style>
  body { margin: 0; font-family: Outfit, "Segoe UI", sans-serif; background: #f3eee6; color: #12171c; }
  main { max-width: 40rem; margin: 0 auto; padding: 4rem 1.25rem; }
  h1 { font-family: Fraunces, Georgia, serif; font-weight: 500; }
  a { color: #12171c; }
</style>
</head>
<body>
<main>
<h1>${escapeHtml(title)}</h1>
<p>${body}</p>
<p><a href="https://lab21.com.au/">Back to lab21.com.au</a></p>
</main>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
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

function clientIp(request) {
  return request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "unknown";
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

async function readBody(request) {
  const contentType = request.headers.get("Content-Type") || "";
  if (contentType.includes("application/json")) {
    return { contentType, data: await request.json() };
  }
  if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const data = {};
    for (const [key, value] of form.entries()) data[key] = String(value);
    return { contentType, data };
  }
  throw new Error("unsupported");
}

async function sendEmail(env, data) {
  const to = env.TO_EMAIL;
  const key = env.RESEND_API_KEY;
  if (!to || !key) throw new Error("missing-config");

  const rows = [
    ["Name", data.name],
    ["Email", data.email],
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
      reply_to: data.email,
      subject: "Lab21 enquiry",
      html,
      text,
    }),
  });
  if (!response.ok) throw new Error("send-failed");
}

export async function handleRequest(request, env) {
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

  if (origin && !ALLOWED_ORIGINS.has(origin) && request.headers.get("Accept")?.includes("application/json")) {
    return json({ ok: false, error: "Origin not allowed." }, 403, origin);
  }

  let parsed;
  try {
    parsed = await readBody(request);
  } catch {
    return json({ ok: false, error: "Send a JSON or form enquiry." }, 400, origin);
  }

  const html = wantsHtml(request, parsed.contentType);
  const checked = validateEnquiry(parsed.data || {});

  if (checked.honeypotFilled) {
    return html
      ? htmlPage("Thank you", "Your enquiry has been sent.", 200)
      : json({ ok: true }, 200, origin);
  }

  if (checked.tooFast) {
    return html
      ? htmlPage("Please try again", "Please try again in a moment.", 400)
      : json({ ok: false, errors: { form: "Please try again in a moment." } }, 400, origin);
  }

  if (Object.keys(checked.errors).length) {
    return html
      ? htmlPage("Please check the form", "Please check the highlighted fields and try again.", 400)
      : json({ ok: false, errors: checked.errors }, 400, origin);
  }

  const ip = clientIp(request);
  if (env.ENQUIRY_RATE_LIMIT) {
    const result = await env.ENQUIRY_RATE_LIMIT.limit({ key: ip });
    if (!result.success) {
      return html
        ? htmlPage("Please wait", "Too many attempts. Please wait a little and try again.", 429)
        : json({ ok: false, error: "Too many attempts. Please wait a little and try again." }, 429, origin);
    }
  } else if (memoryLimited(ip)) {
    return html
      ? htmlPage("Please wait", "Too many attempts. Please wait a little and try again.", 429)
      : json({ ok: false, error: "Too many attempts. Please wait a little and try again." }, 429, origin);
  }

  try {
    await sendEmail(env, checked.data);
  } catch {
    return html
      ? htmlPage("Please try again", "Please try again in a moment.", 500)
      : json({ ok: false, error: "Please try again in a moment." }, 500, origin);
  }

  return html
    ? htmlPage("Thank you", "Your enquiry has been sent.", 200)
    : json({ ok: true }, 200, origin);
}

export default {
  fetch(request, env) {
    return handleRequest(request, env);
  },
};
