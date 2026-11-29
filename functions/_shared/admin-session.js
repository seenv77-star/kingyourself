const cookie = "__Host-ky-admin";
const lifetime = 1800;
const encoder = new TextEncoder();
const format = /^[0-9a-f]{64}$/i;

export function adminKeyAvailable(request, env) {
  const url = new URL(request.url);
  return url.protocol === "https:" && url.hostname === "kingyourself.kr" &&
    typeof env.CONSULT_ADMIN_LOGIN_KEY === "string" && format.test(env.CONSULT_ADMIN_LOGIN_KEY);
}

export async function verifyAdminKey(env, supplied) {
  if (typeof supplied !== "string" || !format.test(supplied)) return false;
  const sample = encoder.encode("ky-admin:login-key");
  const candidate = await hmac({ CONSULT_ADMIN_LOGIN_KEY: supplied });
  const signature = await crypto.subtle.sign("HMAC", candidate, sample);
  return crypto.subtle.verify("HMAC", await hmac(env), signature, sample);
}

async function hmac(env) {
  return crypto.subtle.importKey("raw", encoder.encode(env.CONSULT_ADMIN_LOGIN_KEY.toLowerCase()),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function hex(buffer) {
  return Array.from(new Uint8Array(buffer), value => value.toString(16).padStart(2, "0")).join("");
}

export async function adminSession(env, active = true) {
  let value = "";
  if (active) {
    const claims = String(Math.floor(Date.now() / 1000) + lifetime) + "." + crypto.randomUUID();
    value = claims + "." + hex(await crypto.subtle.sign("HMAC", await hmac(env), encoder.encode("ky-admin:" + claims)));
  }
  return cookie + "=" + value + "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" + (active ? lifetime : 0);
}

export async function isAdminSession(request, env) {
  const raw = (request.headers.get("Cookie") || "").split(";").map(part => part.trim())
    .find(part => part.startsWith(cookie + "="))?.slice(cookie.length + 1) || "";
  const match = /^(\d{10})\.([0-9a-f-]{36})\.([0-9a-f]{64})$/.exec(raw);
  if (!match) return false;
  const now = Math.floor(Date.now() / 1000);
  if (Number(match[1]) <= now || Number(match[1]) > now + lifetime) return false;
  const signature = Uint8Array.from(match[3].match(/../g), value => parseInt(value, 16));
  return crypto.subtle.verify("HMAC", await hmac(env), signature, encoder.encode("ky-admin:" + match[1] + "." + match[2]));
}
