import { restaurant } from "../saffron.config";
import type { MenuItem, RequestType, TableView, KitchenBoard } from "../shared/types";
import { requirePin } from "./auth";
import { ensureDb, resetDemoData } from "./db";
import type { Env } from "./env";
import { canMoveTo, isStatus, nextStatus, parseTable, priceOrder, startOfDay, validateOrderInput } from "./orders";
import * as repo from "./repo";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const error = (message: string, status = 400, extra: Record<string, unknown> = {}) =>
  json({ error: message, ...extra }, status);

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

type Handler = (ctx: { request: Request; env: Env; params: string[]; now: number }) => Promise<Response>;

interface Route {
  method: string;
  pattern: RegExp;
  role?: "kitchen" | "admin";
  handler: Handler;
}

const routes: Route[] = [
  // ----- Guest -----
  {
    method: "GET",
    pattern: /^\/api\/config$/,
    handler: async () => json(restaurant),
  },
  {
    method: "GET",
    pattern: /^\/api\/menu$/,
    handler: async ({ env }) => json(await repo.getMenu(env.DB)),
  },
  {
    method: "POST",
    pattern: /^\/api\/orders$/,
    handler: async ({ request, env, now }) => {
      const input = validateOrderInput(await readJson(request));
      if (!input.ok) return error(input.error);

      // Prices always come from the database, never from the phone.
      const menu = new Map((await repo.getMenu(env.DB)).map((m) => [m.id, m]));
      const priced = priceOrder(input.value.lines, menu);
      if (!priced.ok) return error(priced.error, 409);

      const table = input.value.table;
      if (!(await repo.claimOrderSlot(env.DB, table, now))) {
        return error("Your table just placed an order. Please wait a few seconds before ordering again.", 429, {
          retryAfterSeconds: restaurant.orderCooldownSeconds,
        });
      }
      const id = await repo.insertOrder(env.DB, table, priced.value.lines, priced.value.total, now);
      return json(await repo.getOrder(env.DB, id), 201);
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/tables\/([^/]+)$/,
    handler: async ({ env, params, now }) => {
      const table = parseTable(params[0]);
      if (table === null) return error(`Table number must be between 1 and ${restaurant.tables}.`, 404);
      const [orders, requests] = await Promise.all([
        repo.getTableOrders(env.DB, table),
        repo.getOpenRequests(env.DB, table),
      ]);
      const view: TableView = {
        table,
        orders,
        runningTotal: orders.reduce((sum, o) => sum + o.total, 0),
        pending: {
          waiter: requests.some((r) => r.type === "waiter"),
          bill: requests.some((r) => r.type === "bill"),
        },
        serverNow: now,
      };
      return json(view);
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/tables\/([^/]+)\/requests$/,
    handler: async ({ request, env, params, now }) => {
      const table = parseTable(params[0]);
      if (table === null) return error(`Table number must be between 1 and ${restaurant.tables}.`, 404);
      const body = (await readJson(request)) as { type?: unknown } | undefined;
      const type = body?.type;
      if (type !== "waiter" && type !== "bill") return error('Request type must be "waiter" or "bill".');
      await repo.addRequest(env.DB, table, type as RequestType, now);
      return json({ ok: true }, 201);
    },
  },

  // ----- Kitchen (PIN) -----
  {
    method: "GET",
    pattern: /^\/api\/kitchen\/board$/,
    role: "kitchen",
    handler: async ({ env, now }) => {
      const [orders, requests] = await Promise.all([repo.getKitchenOrders(env.DB), repo.getOpenRequests(env.DB)]);
      const board: KitchenBoard = { orders, requests, serverNow: now };
      return json(board);
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/kitchen\/orders\/(\d+)\/status$/,
    role: "kitchen",
    handler: async ({ request, env, params, now }) => {
      const order = await repo.getOrder(env.DB, Number(params[0]));
      if (!order) return error("Order not found.", 404);
      const body = (await readJson(request)) as { status?: unknown } | undefined;
      // With no status given, move to the next one.
      const to = body?.status === undefined ? nextStatus(order.status) : body.status;
      if (!isStatus(to)) {
        return to === null ? error("This order is already served.", 409) : error("Unknown status.");
      }
      if (!canMoveTo(order.status, to)) {
        return error(`An order can only move forward one step. It is "${order.status}" now.`, 409);
      }
      if (!(await repo.setOrderStatus(env.DB, order.id, order.status, to, now))) {
        return error("Someone else just changed this order. Please try again.", 409);
      }
      return json(await repo.getOrder(env.DB, order.id));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/kitchen\/requests\/(\d+)\/done$/,
    role: "kitchen",
    handler: async ({ env, params, now }) => {
      await repo.markRequestDone(env.DB, Number(params[0]), now);
      return json({ ok: true });
    },
  },

  // ----- Admin (PIN) -----
  {
    method: "GET",
    pattern: /^\/api\/admin\/check$/,
    role: "admin",
    handler: async () => json({ ok: true }),
  },
  {
    method: "PUT",
    pattern: /^\/api\/admin\/menu\/([^/]+)$/,
    role: "admin",
    handler: async ({ request, env, params }) => {
      const current = await repo.getMenuItem(env.DB, decodeURIComponent(params[0]));
      if (!current) return error("Menu item not found.", 404);
      const checked = validateMenuEdit(current, await readJson(request));
      if (typeof checked === "string") return error(checked);
      await repo.updateMenuItem(env.DB, checked);
      return json(checked);
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/admin\/tables$/,
    role: "admin",
    handler: async ({ env }) => json(await repo.getAdminTables(env.DB)),
  },
  {
    method: "POST",
    pattern: /^\/api\/admin\/tables\/([^/]+)\/close$/,
    role: "admin",
    handler: async ({ env, params, now }) => {
      const table = parseTable(params[0]);
      if (table === null) return error(`Table number must be between 1 and ${restaurant.tables}.`, 404);
      const closedOrders = await repo.closeTable(env.DB, table, now);
      return json({ ok: true, closedOrders });
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/admin\/summary$/,
    role: "admin",
    handler: async ({ env, now }) => json(await repo.getSummary(env.DB, startOfDay(now))),
  },
  {
    method: "POST",
    pattern: /^\/api\/admin\/reset$/,
    role: "admin",
    handler: async ({ env }) => {
      await resetDemoData(env.DB);
      return json({ ok: true });
    },
  },
];

/** Applies an admin's changes to a menu item. Returns an error message or the updated item. */
export function validateMenuEdit(current: MenuItem, body: unknown): MenuItem | string {
  if (!body || typeof body !== "object") return "Nothing to update.";
  const b = body as Record<string, unknown>;
  const next = { ...current };
  if (b.name !== undefined) {
    if (typeof b.name !== "string" || !b.name.trim() || b.name.trim().length > 60) return "Name must be 1 to 60 characters.";
    next.name = b.name.trim();
  }
  if (b.description !== undefined) {
    if (typeof b.description !== "string" || b.description.trim().length > 200) return "Description can be at most 200 characters.";
    next.description = b.description.trim();
  }
  if (b.price !== undefined) {
    if (typeof b.price !== "number" || !Number.isInteger(b.price) || b.price < 0 || b.price > 10000) {
      return "Price must be a whole number from 0 to 10000.";
    }
    next.price = b.price;
  }
  if (b.category !== undefined) {
    if (!restaurant.categories.includes(b.category as MenuItem["category"])) return "Unknown category.";
    next.category = b.category as MenuItem["category"];
  }
  if (b.spice !== undefined) {
    if (typeof b.spice !== "number" || !Number.isInteger(b.spice) || b.spice < 0 || b.spice > 3) return "Spice level must be 0 to 3.";
    next.spice = b.spice;
  }
  if (b.veg !== undefined) {
    if (typeof b.veg !== "boolean") return "Veg must be true or false.";
    next.veg = b.veg;
  }
  if (b.soldOut !== undefined) {
    if (typeof b.soldOut !== "boolean") return "Sold out must be true or false.";
    next.soldOut = b.soldOut;
  }
  return next;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    let pathMatched = false;
    for (const route of routes) {
      const match = route.pattern.exec(url.pathname);
      if (!match) continue;
      pathMatched = true;
      if (route.method !== request.method) continue;
      try {
        if (route.role) {
          const denied = await requirePin(request, env, route.role);
          if (denied) return denied;
        }
        await ensureDb(env.DB);
        return await route.handler({ request, env, params: match.slice(1), now: Date.now() });
      } catch (err) {
        console.error(err);
        return error("Something went wrong on the server. Please try again.", 500);
      }
    }
    return pathMatched ? error("Method not allowed.", 405) : error("Not found.", 404);
  },
} satisfies ExportedHandler<Env>;
