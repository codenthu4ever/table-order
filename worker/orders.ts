// Pure order logic: validation, pricing and status rules.
// No database access here, so it is easy to unit test.
import { restaurant } from "../saffron.config";
import { STATUSES, type MenuItem, type OrderLine, type OrderStatus } from "../shared/types";

export const MAX_QTY = 20;
export const MAX_NOTE = 100;
export const MAX_LINES = 30;

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/** Accepts 5 or "5". Returns null unless it is a whole number from 1 to the number of tables. */
export function parseTable(value: unknown, tables = restaurant.tables): number | null {
  const n = typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : value;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > tables) return null;
  return n;
}

export interface RequestedLine {
  id: string;
  qty: number;
  note: string;
}

/** Checks the shape of an order sent by a phone. Any price fields are ignored. */
export function validateOrderInput(body: unknown): Result<{ table: number; lines: RequestedLine[] }> {
  if (!body || typeof body !== "object") return fail("The order is missing.");
  const b = body as Record<string, unknown>;

  const table = parseTable(b.table);
  if (table === null) return fail(`Table number must be between 1 and ${restaurant.tables}.`);

  if (!Array.isArray(b.items) || b.items.length === 0) return fail("Your order has no items.");
  if (b.items.length > MAX_LINES) return fail(`An order can have at most ${MAX_LINES} lines.`);

  const lines: RequestedLine[] = [];
  for (const raw of b.items) {
    if (!raw || typeof raw !== "object") return fail("One of the items is not valid.");
    const r = raw as Record<string, unknown>;
    if (typeof r.id !== "string" || r.id.length === 0 || r.id.length > 64) {
      return fail("One of the items is not valid.");
    }
    if (typeof r.qty !== "number" || !Number.isInteger(r.qty) || r.qty < 1 || r.qty > MAX_QTY) {
      return fail(`Quantity must be a whole number from 1 to ${MAX_QTY}.`);
    }
    let note = "";
    if (r.note !== undefined && r.note !== null) {
      if (typeof r.note !== "string") return fail("Notes must be text.");
      note = r.note.trim();
      if (note.length > MAX_NOTE) return fail(`Notes can be at most ${MAX_NOTE} characters.`);
    }
    lines.push({ id: r.id, qty: r.qty, note });
  }
  return { ok: true, value: { table, lines } };
}

/** Looks up every item in the menu from the database and calculates the total on the server. */
export function priceOrder(
  lines: RequestedLine[],
  menu: Map<string, MenuItem>,
): Result<{ lines: OrderLine[]; total: number }> {
  const priced: OrderLine[] = [];
  let total = 0;
  for (const line of lines) {
    const item = menu.get(line.id);
    if (!item) return fail("One of the items is no longer on the menu. Please refresh the menu.");
    if (item.soldOut) return fail(`Sorry, ${item.name} is sold out. Please remove it from your order.`);
    priced.push({
      itemId: item.id,
      name: item.name,
      unitPrice: item.price,
      qty: line.qty,
      note: line.note,
      veg: item.veg,
    });
    total += item.price * line.qty;
  }
  return { ok: true, value: { lines: priced, total } };
}

/** Status only moves forward one step: Received, Preparing, Ready, Served. */
export function nextStatus(current: OrderStatus): OrderStatus | null {
  const i = STATUSES.indexOf(current);
  return i >= 0 && i < STATUSES.length - 1 ? STATUSES[i + 1] : null;
}

export function canMoveTo(from: OrderStatus, to: OrderStatus): boolean {
  return nextStatus(from) === to;
}

export function isStatus(value: unknown): value is OrderStatus {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

/** Start of "today" (midnight) in the restaurant's time zone, as a timestamp in milliseconds. */
export function startOfDay(nowMs: number, timeZone = restaurant.timeZone): number {
  const offsetAt = (ms: number) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(new Date(ms));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
    return { offset: asUtc - Math.floor(ms / 1000) * 1000, y: get("year"), m: get("month"), d: get("day") };
  };
  const { y, m, d } = offsetAt(nowMs);
  const midnightUtc = Date.UTC(y, m - 1, d);
  let guess = midnightUtc - offsetAt(midnightUtc).offset;
  guess = midnightUtc - offsetAt(guess).offset; // correct for daylight-saving changes
  return guess;
}
