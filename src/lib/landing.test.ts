import { describe, expect, it } from "vitest";
import { showsLanding } from "./landing";

const none = new Headers();

describe("showsLanding", () => {
  it("shows the landing page for a plain load of /", () => {
    expect(showsLanding("/", "GET", none)).toBe(true);
    expect(showsLanding("/", "HEAD", none)).toBe(true);
  });

  it("only at exactly /", () => {
    for (const path of ["/stores", "/me", "/about/x", "//", "/index"]) {
      expect(showsLanding(path, "GET", none)).toBe(false);
    }
  });

  it("never for other methods or server actions", () => {
    expect(showsLanding("/", "POST", none)).toBe(false);
    expect(showsLanding("/", "PUT", none)).toBe(false);
    expect(showsLanding("/", "GET", new Headers({ "Next-Action": "abc" }))).toBe(false);
  });
});
