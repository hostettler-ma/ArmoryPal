import { expect, test } from "../support/fixtures";

const HEADLINE = { level: 1, name: "Actually play your new Brew" } as const;

test.describe("landing page", () => {
  test("signed out, / is the landing page at the same URL; signed in, it's Home", async ({ page, newPlayer }) => {
    const res = await page.goto("/");
    expect(res?.status()).toBe(200);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", HEADLINE)).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https:\/\/armorypal\.com\/?$/);

    const player = await newPlayer();
    await player.page.goto("/");
    await expect(player.page).toHaveURL(/\/$/);
    await expect(player.page.getByRole("link", { name: player.name })).toBeVisible(); // the profile chip
    await expect(player.page.getByRole("heading", HEADLINE)).toHaveCount(0);
  });

  test("other private pages still send signed-out visitors to login", async ({ page }) => {
    for (const path of ["/stores", "/me"]) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path)}$`));
    }
  });

  test("a sign-in code on / still reaches the callback", async ({ page }) => {
    // The ?code= forward runs before the landing rewrite. Without this browser's verifier, the
    // callback asks to sign in again, which proves the code got there.
    await page.goto("/?code=not-a-real-code");
    await expect(page).toHaveURL(/\/login\?error=other_browser&next=%2F$/);
  });

  test("Find your store goes through login and back to the store search", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Find your store" }).first().click();
    await expect(page).toHaveURL(/\/login\?next=%2Fstores$/);
  });

  test("links, sign-in wording and questions", async ({ page }) => {
    await page.goto("/");
    // The invite opens Discord in a new tab, or, without NEXT_PUBLIC_DISCORD_CLIENT_ID, the guide.
    for (const link of await page.getByRole("link", { name: "Add ArmoryBot to Discord" }).all()) {
      const href = await link.getAttribute("href");
      if (href?.startsWith("https://discord.com/")) await expect(link).toHaveAttribute("target", "_blank");
      else expect(href).toBe("/discord-bot");
    }
    await expect(page.getByRole("link", { name: "Read the full guide" })).toHaveAttribute("href", "/discord-bot");

    const google = process.env.NEXT_PUBLIC_ENABLE_GOOGLE_LOGIN === "true";
    await expect(page.getByText(google ? "Free. Sign in with Discord or Google." : "Free. Sign in with Discord.")).toBeVisible();

    const groups = page.locator("details");
    await expect(groups).toHaveCount(6);
    await expect(groups.first()).toHaveAttribute("open", "");
    await expect(groups.nth(1)).not.toHaveAttribute("open", "");
    await page.getByText("My store isn’t listed. What now?").click();
    await expect(page.getByRole("link", { name: /@/ })).toHaveAttribute("href", /^mailto:/);
  });

  test("the sync demo works from both sides", async ({ page }) => {
    await page.goto("/");
    const demo = page.getByRole("region", { name: "Try it: one sign-up list in Discord and in the app" });
    const post = demo.getByRole("figure");
    const app = demo.getByRole("list").last();
    const caption = demo.locator("[aria-live=polite]");
    const appCount = demo.getByText(/^Going \(\d\)$/).last();

    await expect(caption).toHaveText("Try it: tap Going on either side and watch the other one.");
    await expect(appCount).toHaveText("Going (6)");
    await expect(post).toContainText("Going (6)");

    // Going in Discord: You on both lists, marked via Discord in the app.
    await post.getByRole("button", { name: "Going", exact: true }).click();
    await expect(caption).toHaveText("You tapped Going in Discord, and the app has you on the list.");
    await expect(post).toContainText("7. You");
    await expect(appCount).toHaveText("Going (7)");
    await expect(app.getByRole("listitem").last()).toHaveText("Youvia Discord");
    await expect(demo.getByRole("button", { name: "You’re going" })).toBeVisible();

    // Not going takes You off both.
    await post.getByRole("button", { name: "Not going" }).click();
    await expect(post).not.toContainText("7. You");
    await expect(appCount).toHaveText("Going (6)");
    await expect(caption).toHaveText("Try it: tap Going on either side and watch the other one.");

    // I'm going in the app: You on both, no mark.
    await demo.getByRole("button", { name: "I’m going" }).click();
    await expect(caption).toHaveText("You signed up in the app, and the Discord post has you on the list.");
    await expect(post).toContainText("7. You");
    await expect(app.getByRole("listitem").last()).toHaveText("You");

    // Tapping You're going takes You off again.
    await demo.getByRole("button", { name: "You’re going" }).click();
    await expect(post).not.toContainText("7. You");
    await expect(appCount).toHaveText("Going (6)");
  });

  test("no sideways scrolling, and tap targets of at least 44px", async ({ page }) => {
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll("a, button, summary")]
        .filter((el) => {
          const style = getComputedStyle(el);
          const box = el.getBoundingClientRect();
          // Links inside running text are exempt (WCAG 2.5.8's inline exception).
          const inline = style.display === "inline" && el.closest("p, dd, footer");
          return box.width > 0 && !inline && box.height < 44;
        })
        .map((el) => el.textContent?.trim()),
    );
    expect(small).toEqual([]);
  });
});
