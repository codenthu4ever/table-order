import { describe, expect, it } from "vitest";
import type { MenuItem } from "../shared/types";
import { canMoveTo, nextStatus, parseTable, priceOrder, startOfDay, validateOrderInput } from "../worker/orders";

const item = (id: string, price: number, extra: Partial<MenuItem> = {}): MenuItem => ({
  id, name: id, description: "", price, category: "Mains", veg: true, spice: 0, soldOut: false, emoji: "", ...extra,
});
const menu = new Map([
  ["dal", item("dal", 169)],
  ["naan", item("naan", 45)],
  ["gone", item("gone", 99, { soldOut: true })],
]);

describe("parseTable", () => {
  it("accepts 1 to 12 as numbers or text", () => {
    expect(parseTable(1)).toBe(1);
    expect(parseTable("12")).toBe(12);
  });
  it("rejects anything else", () => {
    for (const v of [0, 13, -1, 2.5, "abc", "5a", "", null, undefined, "1e1"]) expect(parseTable(v)).toBeNull();
  });
});

describe("validateOrderInput", () => {
  const ok = { table: 3, items: [{ id: "dal", qty: 2, note: "  less spicy " }] };
  it("accepts a valid order and trims notes", () => {
    const r = validateOrderInput(ok);
    expect(r).toEqual({ ok: true, value: { table: 3, lines: [{ id: "dal", qty: 2, note: "less spicy" }] } });
  });
  it.each([
    [{ ...ok, table: 0 }, "Table number"],
    [{ ...ok, table: 13 }, "Table number"],
    [{ ...ok, items: [] }, "no items"],
    [{ ...ok, items: [{ id: "dal", qty: 0 }] }, "Quantity"],
    [{ ...ok, items: [{ id: "dal", qty: 21 }] }, "Quantity"],
    [{ ...ok, items: [{ id: "dal", qty: 1.5 }] }, "Quantity"],
    [{ ...ok, items: [{ id: "dal", qty: 1, note: "x".repeat(101) }] }, "100 characters"],
    [null, "missing"],
  ])("rejects %j", (body, message) => {
    const r = validateOrderInput(body);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(message);
  });
  it("allows a note of exactly 100 characters", () => {
    expect(validateOrderInput({ table: 1, items: [{ id: "dal", qty: 1, note: "x".repeat(100) }] }).ok).toBe(true);
  });
});

describe("priceOrder", () => {
  it("uses menu prices and ignores anything else", () => {
    const r = priceOrder([{ id: "dal", qty: 2, note: "" }, { id: "naan", qty: 3, note: "" }], menu);
    expect(r.ok && r.value.total).toBe(169 * 2 + 45 * 3);
  });
  it("rejects sold-out and unknown items", () => {
    const sold = priceOrder([{ id: "gone", qty: 1, note: "" }], menu);
    expect(!sold.ok && sold.error).toContain("sold out");
    const unknown = priceOrder([{ id: "pizza", qty: 1, note: "" }], menu);
    expect(!unknown.ok && unknown.error).toContain("no longer on the menu");
  });
});

describe("status rules", () => {
  it("moves forward one step at a time", () => {
    expect(nextStatus("received")).toBe("preparing");
    expect(nextStatus("preparing")).toBe("ready");
    expect(nextStatus("ready")).toBe("served");
    expect(nextStatus("served")).toBeNull();
  });
  it("never moves backwards or skips", () => {
    expect(canMoveTo("received", "preparing")).toBe(true);
    expect(canMoveTo("preparing", "received")).toBe(false);
    expect(canMoveTo("received", "ready")).toBe(false);
    expect(canMoveTo("served", "received")).toBe(false);
    expect(canMoveTo("ready", "ready")).toBe(false);
  });
});

describe("startOfDay", () => {
  it("finds local midnight in Oslo, winter and summer", () => {
    // 5 Dec 2026 14:00 UTC -> midnight Oslo (UTC+1) is 4 Dec 23:00 UTC
    expect(new Date(startOfDay(Date.UTC(2026, 11, 5, 14), "Europe/Oslo")).toISOString()).toBe("2026-12-04T23:00:00.000Z");
    // 1 Jul 2026 00:30 UTC is already 2:30 in Oslo (UTC+2) -> midnight is 30 Jun 22:00 UTC
    expect(new Date(startOfDay(Date.UTC(2026, 6, 1, 0, 30), "Europe/Oslo")).toISOString()).toBe("2026-06-30T22:00:00.000Z");
  });
});
