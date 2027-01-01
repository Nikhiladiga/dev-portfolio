import { cookie, setCookie, signIn, verifyOwner } from "./auth.js";
import { draftAPI } from "./drafts.js";
import { slug } from "../fields";
import { github, livePublishing } from "./github.js";
import { publication } from "./publish.js";

const lifetime = 12 * 60 * 60;

async function digest(value) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(hash)));
}

function error(status, message) {
  return Response.json({ error: message }, { status });
}

async function route(request, env, html) {
  const url = new URL(request.url);
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  if (!local && url.origin !== "https://nikhiladiga.in") return error(404, "Not found.");
  const path = url.pathname.replace(/^\/studio\/?/, "");
  const { STUDIO_DB: db, GOOGLE_CLIENT_ID: clientId } = env;
  if (!db || !/^[\w-]+\.apps\.googleusercontent\.com$/.test(clientId)) {
    if (local && !path && request.method === "GET") return signIn("");
    return error(503, "Studio is not configured.");
  }

  const now = Math.floor(Date.now() / 1000);
  const get = request.method === "GET";
  if (!get && request.method !== "POST") return error(405, "Method not allowed.");
  if (!get && (request.headers.get("Origin") !== url.origin || request.headers.get("X-Studio") !== "1"))
    return error(403, "Same-origin request required.");

  if (!get && path === "login") {
    const nonce = cookie(request, "nonce");
    if (
      !nonce ||
      !request.headers.has("Content-Length") ||
      Number(request.headers.get("Content-Length")) > 16384
    )
      return error(403, "Sign-in expired.");
    const { credential } = await request.json();
    if (!(await verifyOwner(credential, clientId, nonce).catch(() => false)))
      return error(403, "Access denied.");
    const token = crypto.randomUUID();
    await db.batch([
      db.prepare("DELETE FROM sessions WHERE expires <= ?").bind(now),
      db.prepare("INSERT INTO sessions VALUES (?, ?)").bind(await digest(token), now + lifetime),
    ]);
    const headers = new Headers();
    headers.append("Set-Cookie", setCookie("session", token, lifetime));
    headers.append("Set-Cookie", setCookie("nonce", "", 0));
    return new Response(null, { status: 204, headers });
  }

  const session = cookie(request, "session");
  const key = session && (await digest(session));
  if (!get && path === "api/logout") {
    if (key) await db.prepare("DELETE FROM sessions WHERE digest = ?").bind(key).run();
    return Response.json({}, { headers: { "Set-Cookie": setCookie("session", "", 0) } });
  }
  if (
    !key ||
    !(await db.prepare("SELECT 1 FROM sessions WHERE digest = ? AND expires > ?").bind(key, now).first())
  ) {
    if (get && !path) return signIn(clientId);
    return error(401, "Sign in again in another tab, then retry saving here.");
  }
  if (get && !path) return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  const publishing = /^api\/(review|publish|track)\/([^/]+)$/.exec(path);
  if (publishing) {
    if (get) return error(405, "POST required.");
    const id = slug.parse(publishing[2]);
    const { revision } = await request.json();
    return Response.json(
      await publication(db, id, publishing[1], revision, livePublishing(url, env), () => github(env)),
    );
  }
  if (path.startsWith("api/")) return draftAPI(request, db, path.slice(4));
  if (get && /^(client\.js|style\.css|assets\/[\w.-]+)$/.test(path)) return env.ASSETS.fetch(request);
  return error(404, "Not found.");
}

export async function handle(request, env, html) {
  let result;
  try {
    result = await route(request, env, html);
  } catch (err) {
    if (err.publishError) result = error(err.status, err.message);
    else if (err.name === "ZodError" || err instanceof SyntaxError)
      result = error(400, err.issues?.[0]?.message ?? "Invalid request.");
    else result = error(500, "Studio could not complete the request. Your changes have not been confirmed.");
  }
  const response = new Response(result.body, result);
  const headers = response.headers;
  headers.set("Cache-Control", "private, no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  if (!headers.has("Content-Security-Policy"))
    headers.set(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; font-src 'self' data:",
    );
  return response;
}
