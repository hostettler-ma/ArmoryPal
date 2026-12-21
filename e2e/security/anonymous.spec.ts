import { expect, test } from "../support/fixtures";
import { E2E_STORE_ID, localEnv } from "../support/env";
import { expectAnonLockedOut } from "../support/lockdown";

// "/" isn't here: signed out it's the landing page (checked below).
const PROTECTED_PAGES = [
  "/stores",
  `/stores/${E2E_STORE_ID}`,
  `/stores/${E2E_STORE_ID}/history`,
  "/events/00000000-0000-4000-a000-000000000000",
  "/me",
  "/welcome",
  "/notifications",
  "/settings/notifications",
  "/admin",
  "/admin/stores/new",
];

test("every page except login needs a session", async ({ page }) => {
  for (const path of PROTECTED_PAGES) {
    const res = await page.request.get(path, { maxRedirects: 0 });
    expect([302, 303, 307, 308], `${path} should redirect`).toContain(res.status());
    expect(res.headers()["location"], path).toMatch(/\/login(\?|$)/);
  }
});

test("signed out, / is the public landing page, but a server action on / still needs a session", async ({ page }) => {
  for (const method of ["GET", "HEAD"] as const) {
    const res = await page.request.fetch("/", { method, maxRedirects: 0 });
    expect(res.status(), method).toBe(200);
  }
  expect(await (await page.request.get("/")).text()).toContain("Actually play your new Brew");

  // Only plain page loads get the landing page: a server action posted to / is redirected.
  const action = await page.request.post("/", { headers: { "Next-Action": "0000" }, maxRedirects: 0 });
  expect([302, 303, 307, 308]).toContain(action.status());
  expect(action.headers()["location"]).toMatch(/\/login(\?|$)/);
});

test("the link-preview images are public, for Discord and other link previews", async ({ page }) => {
  await page.goto("/");
  for (const name of ["og:image", "twitter:image"]) {
    const attr = name.startsWith("og:") ? "property" : "name";
    const url = await page.locator(`meta[${attr}="${name}"]`).getAttribute("content");
    expect(url, name).toBeTruthy();
    // Absolute on the live site (metadataBase); fetch the same path from this server.
    const { pathname, search } = new URL(url!);
    const res = await page.request.get(pathname + search, { maxRedirects: 0 });
    expect(res.status(), name).toBe(200);
    expect(res.headers()["content-type"], name).toBe("image/png");
  }
});

test("the dev sign-in is off in a production build", async ({ page }) => {
  // devLoginEnabled() is only true under `next dev`; CI runs `next start`, like Vercel.
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "ArmoryPal" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Dev sign-in" })).toHaveCount(0);
  await expect(page.getByText("Dev sign-in")).toHaveCount(0);
});

test("the database API is closed to signed-out visitors (production grants)", async () => {
  const env = localEnv();
  const surface = await expectAnonLockedOut(env.url, env.publishableKey, { callFunctions: true });

  // Positive control: the same requests with the secret key succeed, so the checks above are real.
  for (const table of surface.tables) {
    const res = await fetch(`${env.url}/rest/v1/${table}?select=*&limit=1`, { headers: { apikey: env.secretKey } });
    expect(res.status, `service role can read ${table}`).toBe(200);
  }
});

test("auth API: anonymous sign-in is off", async () => {
  const env = localEnv();
  const headers = { apikey: env.publishableKey, "Content-Type": "application/json" };
  const anonymous = await fetch(`${env.url}/auth/v1/signup`, { method: "POST", headers, body: "{}" });
  expect(anonymous.status, "anonymous sign-ins").toBeGreaterThanOrEqual(400);
});
