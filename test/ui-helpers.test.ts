import { describe, expect, it } from "vitest";
import { tableFromUrl } from "../src/guest/table";
import { ageLevel } from "../src/kitchen/age";

describe("guest link", () => {
  it("reads a valid table number", () => {
    expect(tableFromUrl("?table=5")).toBe(5);
    expect(tableFromUrl("?table=12")).toBe(12);
  });
  it("returns null for a missing or bad table number (friendly message is shown)", () => {
    for (const s of ["", "?", "?table=", "?table=0", "?table=13", "?table=abc", "?table=5.5", "?table=-1", "?tbl=5"]) {
      expect(tableFromUrl(s)).toBeNull();
    }
  });
});

describe("kitchen card colour", () => {
  it("is amber after 10 minutes and red after 20", () => {
    expect(ageLevel(0)).toBe("fresh");
    expect(ageLevel(9)).toBe("fresh");
    expect(ageLevel(10)).toBe("amber");
    expect(ageLevel(19)).toBe("amber");
    expect(ageLevel(20)).toBe("red");
    expect(ageLevel(45)).toBe("red");
  });
});
