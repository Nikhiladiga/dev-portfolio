import { createRemoteJWKSet, jwtVerify } from "jose";

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const owner = "nikhiladigaz@gmail.com";

/** @param {import("jose").JWTVerifyGetKey} [keys] */
export async function verifyOwner(credential, clientId, nonce, keys = googleKeys) {
  if (!clientId || !nonce || !credential) return false;
  const { payload } = await jwtVerify(credential, keys, {
    algorithms: ["RS256"],
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: clientId,
    requiredClaims: ["sub", "iat", "exp"],
    maxTokenAge: "5m",
  });
  return (
    payload.nonce === nonce &&
    payload.email_verified === true &&
    payload.email?.toLowerCase() === owner &&
    (!payload.azp || payload.azp === clientId)
  );
}

export function cookie(request, name) {
  const prefix = "__Host-studio-" + name + "=";
  return request.headers
    .get("Cookie")
    ?.split(/;\s*/)
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

export function setCookie(name, value, seconds) {
  return `__Host-studio-${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${seconds}`;
}

export function signIn(clientId) {
  const nonce = crypto.randomUUID();
  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "Set-Cookie": setCookie("nonce", nonce, 600),
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    "Content-Security-Policy": [
      "default-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'none'",
      "img-src 'self' data: https://accounts.google.com",
      "connect-src 'self' https://accounts.google.com/gsi/",
      "frame-src https://accounts.google.com/gsi/",
      "style-src 'unsafe-inline' https://accounts.google.com/gsi/style",
      `script-src 'nonce-${nonce}' https://accounts.google.com/gsi/client`,
    ].join("; "),
  };
  return new Response(
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign in · Writing Studio</title>
<style>
body{margin:0;min-height:100svh;display:grid;place-items:center;color:#17191b;font:16px system-ui}
main{padding:24px;max-width:340px}b{display:inline-block;background:#04d9ff;border:2px solid;border-radius:8px;padding:8px;letter-spacing:-1px}
h1{margin:24px 0 6px;letter-spacing:-1.5px}p{color:#525d63;margin:0 0 28px}#message{margin:18px 0;min-height:44px}
</style></head><body><main>
<b>NA</b><h1>Writing Studio</h1><p>Sign in with the portfolio owner’s Google account.</p>
<div id="signin"></div><p id="message" role="status">${clientId ? "Loading Google sign-in…" : "Local preview · Google sign-in isn’t configured. Private drafts are locked."}</p>
</main>
<script nonce="${nonce}">
const message = document.getElementById("message");
async function login({credential}) {
  message.textContent = "Signing in…";
  try {
    const result = await fetch("/studio/login", {method:"POST",headers:{"Content-Type":"application/json","X-Studio":"1"},body:JSON.stringify({credential})});
    if (result.ok) return location.reload();
    message.textContent = result.status === 403 ? "Access denied. Try the owner’s Google account or reload to start again." : "Sign-in failed. Please reload and try again.";
  } catch { message.textContent = "Couldn’t connect. Please try again."; }
}
const script = document.createElement("script");
script.src = "https://accounts.google.com/gsi/client";
script.onload = () => {
  google.accounts.id.initialize({client_id:"${clientId}",nonce:"${nonce}",callback:login});
  google.accounts.id.renderButton(document.getElementById("signin"),{type:"standard",size:"large",width:280});
  message.textContent = "";
};
script.onerror = () => message.textContent = "Couldn’t load Google sign-in. Check your connection and reload.";
if (${Boolean(clientId)}) document.head.append(script);
</script></body></html>`,
    { headers, status: clientId ? 200 : 503 },
  );
}
