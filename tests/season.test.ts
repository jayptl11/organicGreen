import { describe, expect, it } from "vitest";
import { defaults, seasonAt, seasonSettings } from "../lib/season";

describe("seasonal decoration", () => {
  it.each([
    ["2026-12-31T16:59Z", "dong"],
    ["2026-12-31T17:00Z", "xuan"],
    ["2026-03-31T17:00Z", "ha"],
    ["2026-06-30T17:00Z", "thu"],
    ["2026-09-30T17:00Z", "dong"],
  ])("uses Vietnam time at %s", (time, season) => {
    expect(seasonAt("auto", new Date(time))).toBe(season);
  });
  it("keeps manual and off settings, ignores unknown values", () => {
    expect(seasonAt("tet", new Date("2026-06-01"))).toBe("tet");
    expect(seasonSettings({ enabled: "off", wind: "left", mode: "constructor", density: 1000 })).toEqual({
      ...defaults,
      enabled: "off",
      wind: "left",
    });
  });
});
