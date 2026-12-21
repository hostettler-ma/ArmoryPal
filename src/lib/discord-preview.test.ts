import { describe, expect, it } from "vitest";
import { demoCaption, demoPeople, demoPost, demoReduce, discordInline, discordTimestamp, EXAMPLE_POST, type DemoJoin } from "./discord-preview";

const opts = { timeZone: "America/Chicago", now: new Date("2026-11-24T16:00:00Z") };
const unix = Date.parse("2026-11-27T00:30:00Z") / 1000; // Thu Nov 26, 6:30 PM in Chicago

describe("discordTimestamp", () => {
  it("formats Discord's timestamp styles in the reader's zone", () => {
    expect(discordTimestamp(unix, "t", opts)).toBe("6:30 PM");
    expect(discordTimestamp(unix, "D", opts)).toBe("November 26, 2026");
    expect(discordTimestamp(unix, "R", opts)).toBe("in 2 days");
    expect(discordTimestamp(unix, "f", opts)).toMatch(/^November 26, 2026.*6:30 PM$/);
  });
});

describe("discordInline", () => {
  it("parses bold, links, timestamps and escapes", () => {
    expect(discordInline(`**Moved** from <t:${unix}:t>. Snatch \\(Red\\) +2 more in [ArmoryPal](https://a.test/e)`, opts)).toEqual([
      { kind: "bold", text: "Moved" },
      { kind: "text", text: " from " },
      { kind: "time", text: "6:30 PM" },
      { kind: "text", text: ". Snatch (Red) +2 more in " },
      { kind: "link", text: "ArmoryPal", href: "https://a.test/e" },
    ]);
  });

  it("leaves plain text alone", () => {
    expect(discordInline("Nothing needed right now.", opts)).toEqual([{ kind: "text", text: "Nothing needed right now." }]);
  });
});

describe("EXAMPLE_POST", () => {
  it("is the bot's real rendering, with Going and Not going buttons", () => {
    const embed = EXAMPLE_POST.embeds![0];
    expect(embed.title).toBe("Thursday Armory");
    expect(embed.fields?.map((f) => f.name)).toContain("Going (6)");
    expect(EXAMPLE_POST.components?.flatMap((r) => r.components.map((b) => b.label))).toEqual(["Going", "Not going", "Open in ArmoryPal"]);
  });
});

describe("sync demo", () => {
  const goingCount = (join: DemoJoin) =>
    demoPost(join).embeds?.[0].fields?.find((f) => f.name === "👥 Going")?.value;
  const postText = (join: DemoJoin) => JSON.stringify(demoPost(join).embeds?.[0].fields);

  it("going from either side adds You once, and leaving takes you off", () => {
    expect(demoReduce(null, "discord-going")).toBe("discord");
    expect(demoReduce(null, "app-going")).toBe("app");
    expect(demoReduce("discord", "app-going")).toBe("discord");
    expect(demoReduce("app", "discord-going")).toBe("app");
    expect(demoReduce("discord", "leave")).toBeNull();
    expect(demoReduce("app", "leave")).toBeNull();
    expect(demoReduce(null, "leave")).toBeNull();
  });

  it("both sides show the same people", () => {
    expect(demoPeople(null).map((p) => p.name)).toEqual(["Riley", "Sam", "Alex", "Jordan", "Casey", "Morgan"]);
    expect(goingCount(null)).toBe("6");
    expect(postText(null)).not.toContain("You");

    for (const join of ["discord", "app"] as const) {
      const people = demoPeople(join);
      expect(people).toHaveLength(7);
      expect(people.at(-1)).toEqual({ name: "You", requests: 0, isYou: true, viaDiscord: join === "discord" });
      expect(goingCount(join)).toBe("7");
      expect(postText(join)).toContain("7. You");
    }
  });

  it("marks only a Discord sign-up as via Discord", () => {
    expect(demoPeople("discord").filter((p) => p.viaDiscord).map((p) => p.name)).toEqual(["You"]);
    expect(demoPeople("app").some((p) => p.viaDiscord)).toBe(false);
  });

  it("renders the real post: interactive buttons, format, open requests", () => {
    const post = demoPost(null);
    expect(post.components?.[0].components.map((b) => b.label)).toEqual(["Going", "Not going"]);
    expect(post.components?.[0].components.every((b) => !b.disabled)).toBe(true);
    expect(postText(null)).toContain("Classic Constructed");
    expect(postText(null)).toContain("Open requests (2)");
  });

  it("says what happened", () => {
    expect(demoCaption(null)).toBe("Try it: tap Going on either side and watch the other one.");
    expect(demoCaption("discord")).toBe("You tapped Going in Discord, and the app has you on the list.");
    expect(demoCaption("app")).toBe("You signed up in the app, and the Discord post has you on the list.");
  });
});
