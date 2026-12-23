const ALLOWED_ORIGINS = [
  "https://sujanchandray.github.io",
  "http://localhost:5500",
  "http://127.0.0.1:5500"
];

function corsHeaders(origin) {
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(origin) }
  });
}

function b64url(bytes) {
  let s = "";
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (const b of arr) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function b64urlToBytes(text) {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4);
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}

function b64urlJson(obj) {
  return b64url(new TextEncoder().encode(JSON.stringify(obj)));
}

async function hmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function signChallenge(secret, payload) {
  const body = b64urlJson(payload);
  const key = await hmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return body + "." + b64url(sig);
}

async function readChallenge(secret, token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 2) return null;
  const key = await hmacKey(secret);
  const ok = await crypto.subtle.verify(
    "HMAC",
    key,
    b64urlToBytes(parts[1]),
    new TextEncoder().encode(parts[0])
  );
  if (!ok) return null;
  const jsonText = new TextDecoder().decode(b64urlToBytes(parts[0]));
  return JSON.parse(jsonText);
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}

function randomCode() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
  return String(n).padStart(6, "0");
}

async function verifyTurnstile(secret, token, ip) {
  const body = new URLSearchParams();
  body.set("secret", secret);
  body.set("response", token || "");
  if (ip) body.set("remoteip", ip);
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body
  });
  const data = await res.json();
  return Boolean(data.success);
}

async function sendCodeEmail(env, email, name, code) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": env.BREVO_API_KEY,
      Accept: "application/json",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      sender: {
        name: env.MAIL_FROM_NAME || "TigerAUDIOi",
        email: env.MAIL_FROM
      },
      to: [{ email: email, name: name }],
      subject: "Your TigerAUDIOi download code",
      textContent:
        "Hello " + name + ",\n\n" +
        "Your TigerAUDIOi download verification code is: " + code + "\n\n" +
        "This code expires in 10 minutes. If you did not request a download, ignore this email.\n"
    })
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error("Email send failed: " + detail);
  }
}

async function notifyFormspree(env, payload) {
  if (!env.FORMSPREE_URL) return;
  await fetch(env.FORMSPREE_URL, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      name: payload.name,
      email: payload.email,
      asset: payload.asset,
      product: "TigerAUDIOi",
      _subject: "TigerAUDIOi download request"
    })
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (request.method !== "POST") {
      return json({ error: "Method not allowed" }, 405, origin);
    }

    const url = new URL(request.url);
    let body;
    try {
      body = await request.json();
    } catch (_) {
      return json({ error: "Invalid JSON" }, 400, origin);
    }

    try {
      if (url.pathname.endsWith("/request-code")) {
        const name = String(body.name || "").trim();
        const email = String(body.email || "").trim().toLowerCase();
        const asset = body.asset === "portable" ? "portable" : "setup";
        if (!name || name.split(/\s+/).length < 2) {
          return json({ error: "Please enter your full name." }, 400, origin);
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return json({ error: "Please enter a valid email address." }, 400, origin);
        }
        const human = await verifyTurnstile(
          env.TURNSTILE_SECRET,
          body.turnstileToken,
          request.headers.get("CF-Connecting-IP")
        );
        if (!human) return json({ error: "Human verification failed." }, 400, origin);

        const code = randomCode();
        const challenge = await signChallenge(env.WORKER_SECRET, {
          name,
          email,
          asset,
          codeHash: await sha256Hex(code + ":" + email),
          exp: Date.now() + 10 * 60 * 1000
        });
        await sendCodeEmail(env, email, name, code);
        return json({ challenge }, 200, origin);
      }

      if (url.pathname.endsWith("/verify-code")) {
        const payload = await readChallenge(env.WORKER_SECRET, body.challenge);
        const code = String(body.code || "").trim();
        if (!payload || payload.exp < Date.now()) {
          return json({ error: "That code has expired. Request a new one." }, 400, origin);
        }
        const expected = await sha256Hex(code + ":" + payload.email);
        if (expected !== payload.codeHash) {
          return json({ error: "That code is not valid." }, 400, origin);
        }
        await notifyFormspree(env, payload);
        return json({ ok: true }, 200, origin);
      }

      return json({ error: "Not found" }, 404, origin);
    } catch (err) {
      return json({ error: "Verification service error." }, 500, origin);
    }
  }
};
