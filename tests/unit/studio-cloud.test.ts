import { describe, expect, it } from "vitest";
import { generateKeyPair, SignJWT } from "jose";
import { verifyOwner } from "../../studio/cloud/auth";
import { handle } from "../../studio/cloud/handler";

const client = "test.apps.googleusercontent.com";
const origin = "https://nikhiladiga.in";
const env = { GOOGLE_CLIENT_ID: client, STUDIO_DB: {} };
const shell = "private-editor-shell";

describe("Google-only Studio", () => {
  it("accepts only a fresh, signed Google credential for the owner, this client and this login", async () => {
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    async function check(overrides = {}, key = privateKey) {
      const token = await new SignJWT({
        email: "nikhiladigaz@gmail.com",
        email_verified: true,
        nonce: "expected",
        aud: client,
        iss: "https://accounts.google.com",
        sub: "123",
        exp: Math.floor(Date.now() / 1000) + 60,
        ...overrides,
      })
        .setProtectedHeader({ alg: "RS256" })
        .setIssuedAt()
        .sign(key);
      return verifyOwner(token, client, "expected", async () => publicKey).catch(() => false);
    }
    expect(await check()).toBe(true);
    for (const change of [
      { email: "someone@gmail.com" },
      { email_verified: false },
      { email_verified: "true" },
      { aud: "other" },
      { azp: "other" },
      { iss: "https://example.org" },
      { exp: 1 },
      { nonce: "other" },
    ])
      expect(await check(change)).toBe(false);
    expect(await check({}, (await generateKeyPair("RS256")).privateKey)).toBe(false);
  });

  it("gates the shell, scripts, drafts and images, even on alternative hosts", async () => {
    for (const path of ["/studio", "/studio/", "/studio/?post=test"]) {
      const res = await handle(new Request(origin + path), env, shell);
      const text = await res.text();
      expect(text).not.toContain(shell);
      expect(text).toContain("accounts.google.com/gsi/client");
      expect(res.headers.get("Set-Cookie")).toContain("Secure; HttpOnly; SameSite=Strict");
      expect(res.headers.get("Cache-Control")).toContain("no-store");
    }
    for (const path of ["api/posts", "api/posts/test", "api/image/test/x.png", "client.js", "assets/x.js"]) {
      const req = new Request(origin + "/studio/" + path, { headers: { "X-Studio": "1" } });
      expect((await handle(req, env, shell)).status).toBe(401);
    }
    expect((await handle(new Request("https://example.pages.dev/studio/"), env, shell)).status).toBe(404);
    expect((await handle(new Request(origin + "/studio/"), {}, shell)).status).toBe(503);
    const attack = new Request(origin + "/studio/api/create", {
      method: "POST",
      headers: { Origin: "https://example.org", "X-Studio": "1" },
    });
    expect((await handle(attack, env, shell)).status).toBe(403);
  });
});
