import { beforeEach, describe, expect, it } from "vitest";
import { ADMIN, KITCHEN, api, clearCooldown, env, freshDb } from "./helpers";

beforeEach(freshDb);

const order = (table: number, items: { id: string; qty: number; note?: string; price?: number }[]) =>
  api("/api/orders", { body: { table, items } });

describe("menu", () => {
  it("returns the seeded menu with about 28 items", async () => {
    const { status, data } = await api("/api/menu");
    expect(status).toBe(200);
    expect(data.length).toBeGreaterThanOrEqual(25);
    expect(data.find((m: any) => m.id === "butter-chicken")).toMatchObject({ price: 229, veg: false, soldOut: false });
  });
});

describe("placing an order", () => {
  it("stores the right items and the server-calculated total", async () => {
    const { status, data } = await order(5, [
      { id: "butter-chicken", qty: 2, note: "less spicy" },
      { id: "garlic-naan", qty: 3 },
    ]);
    expect(status).toBe(201);
    expect(data.total).toBe(229 * 2 + 45 * 3);
    expect(data.status).toBe("received");
    expect(data.items).toEqual([
      { itemId: "butter-chicken", name: "Butter Chicken", unitPrice: 229, qty: 2, note: "less spicy", veg: false },
      { itemId: "garlic-naan", name: "Garlic Naan", unitPrice: 45, qty: 3, note: "", veg: true },
    ]);

    // And it really is in the database.
    const row = await env.DB.prepare(`SELECT total, table_no FROM orders WHERE id = ?`).bind(data.id).first();
    expect(row).toEqual({ total: 593, table_no: 5 });
    const lines = await env.DB.prepare(`SELECT item_id, qty FROM order_items WHERE order_id = ?`).bind(data.id).all();
    expect(lines.results).toEqual([
      { item_id: "butter-chicken", qty: 2 },
      { item_id: "garlic-naan", qty: 3 },
    ]);
  });

  it("ignores a changed price sent from the phone", async () => {
    const { status, data } = await api("/api/orders", {
      body: { table: 2, total: 1, items: [{ id: "lamb-rogan-josh", qty: 1, price: 1, unitPrice: 1 }] },
    });
    expect(status).toBe(201);
    expect(data.items[0].unitPrice).toBe(259);
    expect(data.total).toBe(259);
  });

  it("uses the current database price after an admin changes it", async () => {
    await api("/api/admin/menu/dal-tadka", { method: "PUT", headers: ADMIN, body: { price: 150 } });
    const { data } = await order(1, [{ id: "dal-tadka", qty: 2 }]);
    expect(data.total).toBe(300);
  });

  it.each([
    ["a sold-out item", 4, [{ id: "keema-naan", qty: 1 }], 409, "Sorry, Keema Naan is sold out."],
    ["an unknown item", 4, [{ id: "pizza", qty: 1 }], 409, "no longer on the menu"],
    ["table 0", 0, [{ id: "dal-tadka", qty: 1 }], 400, "Table number must be between 1 and 12."],
    ["table 13", 13, [{ id: "dal-tadka", qty: 1 }], 400, "Table number must be between 1 and 12."],
    ["a quantity of 0", 4, [{ id: "dal-tadka", qty: 0 }], 400, "Quantity must be a whole number from 1 to 20."],
    ["a quantity of 21", 4, [{ id: "dal-tadka", qty: 21 }], 400, "Quantity must be a whole number from 1 to 20."],
    ["a 101-character note", 4, [{ id: "dal-tadka", qty: 1, note: "x".repeat(101) }], 400, "at most 100 characters"],
    ["no items", 4, [], 400, "no items"],
  ])("rejects an order with %s", async (_label, table, items, status, message) => {
    const res = await order(table as number, items as any);
    expect(res.status).toBe(status);
    expect(res.data.error).toContain(message);
    const count = await env.DB.prepare(`SELECT COUNT(*) AS n FROM orders`).first<{ n: number }>();
    expect(count?.n).toBe(0);
  });

  it("rejects a body that is not JSON", async () => {
    const res = await api("/api/orders", { method: "POST", body: "not json" });
    expect(res.status).toBe(400);
    expect(res.data.error).toBe("The order is missing.");
  });

  it("rejects an item the admin has just marked sold out", async () => {
    await api("/api/admin/menu/mango-lassi", { method: "PUT", headers: ADMIN, body: { soldOut: true } });
    const res = await order(3, [{ id: "mango-lassi", qty: 1 }]);
    expect(res.status).toBe(409);
    expect(res.data.error).toContain("sold out");
  });
});

describe("order rate limit", () => {
  it("stops a second order from the same table within the cooldown", async () => {
    expect((await order(6, [{ id: "masala-chai", qty: 1 }])).status).toBe(201);
    const again = await order(6, [{ id: "masala-chai", qty: 1 }]);
    expect(again.status).toBe(429);
    expect(again.data.error).toContain("wait a few seconds");
    // Another table is not affected.
    expect((await order(7, [{ id: "masala-chai", qty: 1 }])).status).toBe(201);
  });

  it("allows only one of two orders sent at the same moment (double tap)", async () => {
    const results = await Promise.all([
      order(8, [{ id: "masala-chai", qty: 1 }]),
      order(8, [{ id: "masala-chai", qty: 1 }]),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 429]);
  });
});

describe("table view", () => {
  it("two tables ordering at the same time do not see each other's orders", async () => {
    const [a, b] = await Promise.all([
      order(1, [{ id: "paneer-tikka", qty: 1 }]),
      order(2, [{ id: "chicken-65", qty: 2 }]),
    ]);
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);

    const t1 = (await api("/api/tables/1")).data;
    const t2 = (await api("/api/tables/2")).data;
    expect(t1.orders.map((o: any) => o.id)).toEqual([a.data.id]);
    expect(t2.orders.map((o: any) => o.id)).toEqual([b.data.id]);
    expect(t1.orders[0].items[0].itemId).toBe("paneer-tikka");
    expect(t1.runningTotal).toBe(129);
    expect(t2.runningTotal).toBe(270);
  });

  it("shows the running total across all of the table's orders", async () => {
    await order(9, [{ id: "jeera-rice", qty: 1 }]);
    await clearCooldown(9);
    await order(9, [{ id: "gulab-jamun", qty: 2 }]);
    const view = (await api("/api/tables/9")).data;
    expect(view.orders).toHaveLength(2);
    expect(view.runningTotal).toBe(55 + 69 * 2);
  });

  it("returns 404 with a clear message for a bad table number", async () => {
    for (const t of ["0", "13", "abc"]) {
      const res = await api(`/api/tables/${t}`);
      expect(res.status).toBe(404);
      expect(res.data.error).toContain("between 1 and 12");
    }
  });
});

describe("waiter calls and bill requests", () => {
  it("shows the request to the kitchen and the guest, without duplicates", async () => {
    expect((await api("/api/tables/4/requests", { body: { type: "waiter" } })).status).toBe(201);
    await api("/api/tables/4/requests", { body: { type: "waiter" } });
    await api("/api/tables/4/requests", { body: { type: "bill" } });

    const board = (await api("/api/kitchen/board", { headers: KITCHEN })).data;
    expect(board.requests.map((r: any) => [r.table, r.type])).toEqual([
      [4, "waiter"],
      [4, "bill"],
    ]);
    expect((await api("/api/tables/4")).data.pending).toEqual({ waiter: true, bill: true });

    await api(`/api/kitchen/requests/${board.requests[0].id}/done`, { method: "POST", headers: KITCHEN });
    expect((await api("/api/tables/4")).data.pending).toEqual({ waiter: false, bill: true });
  });

  it("rejects an unknown request type or table", async () => {
    expect((await api("/api/tables/4/requests", { body: { type: "pizza" } })).status).toBe(400);
    expect((await api("/api/tables/99/requests", { body: { type: "bill" } })).status).toBe(404);
  });
});

describe("order status", () => {
  it("moves forward only: Received, Preparing, Ready, Served", async () => {
    const { data: o } = await order(3, [{ id: "fish-curry", qty: 1 }]);
    const advance = (status?: string) =>
      api(`/api/kitchen/orders/${o.id}/status`, { method: "POST", headers: KITCHEN, body: status ? { status } : {} });

    // Cannot skip ahead.
    expect((await advance("ready")).status).toBe(409);

    expect((await advance()).data.status).toBe("preparing");
    // Cannot go back.
    const back = await advance("received");
    expect(back.status).toBe(409);
    expect(back.data.error).toContain("only move forward");

    expect((await advance("ready")).data.status).toBe("ready");
    expect((await advance()).data.status).toBe("served");

    const done = await advance();
    expect(done.status).toBe(409);
    expect(done.data.error).toBe("This order is already served.");

    // The guest sees the change.
    expect((await api("/api/tables/3")).data.orders[0].status).toBe("served");
    // Served orders leave the kitchen board.
    expect((await api("/api/kitchen/board", { headers: KITCHEN })).data.orders).toHaveLength(0);
  });

  it("lists open orders on the board oldest first", async () => {
    const first = (await order(10, [{ id: "dal-tadka", qty: 1 }])).data;
    const second = (await order(11, [{ id: "dal-tadka", qty: 1 }])).data;
    const board = (await api("/api/kitchen/board", { headers: KITCHEN })).data;
    expect(board.orders.map((o: any) => o.id)).toEqual([first.id, second.id]);
  });

  it("returns 404 for an unknown order", async () => {
    const res = await api(`/api/kitchen/orders/9999/status`, { method: "POST", headers: KITCHEN, body: {} });
    expect(res.status).toBe(404);
  });
});

describe("PIN protection", () => {
  const kitchenCalls: [string, string][] = [
    ["GET", "/api/kitchen/board"],
    ["POST", "/api/kitchen/orders/1/status"],
    ["POST", "/api/kitchen/requests/1/done"],
  ];
  const adminCalls: [string, string][] = [
    ["GET", "/api/admin/check"],
    ["GET", "/api/admin/tables"],
    ["GET", "/api/admin/summary"],
    ["PUT", "/api/admin/menu/dal-tadka"],
    ["POST", "/api/admin/tables/1/close"],
    ["POST", "/api/admin/reset"],
  ];

  it.each(kitchenCalls)("kitchen %s %s refuses no PIN, a wrong PIN and the admin PIN", async (method, path) => {
    for (const headers of [{}, { "X-Pin": "0000" }, ADMIN]) {
      const res = await api(path, { method, headers, body: method === "GET" ? undefined : {} });
      expect(res.status).toBe(401);
      expect(res.data.error).toBe("Wrong PIN.");
    }
  });

  it.each(adminCalls)("admin %s %s refuses no PIN, a wrong PIN and the kitchen PIN", async (method, path) => {
    for (const headers of [{}, { "X-Pin": "0000" }, KITCHEN]) {
      const res = await api(path, { method, headers, body: method === "GET" ? undefined : { price: 1 } });
      expect(res.status).toBe(401);
    }
    // Nothing changed.
    const dal = await env.DB.prepare(`SELECT price FROM menu_items WHERE id = 'dal-tadka'`).first<{ price: number }>();
    expect(dal?.price).toBe(169);
  });

  it("accepts the correct PINs", async () => {
    expect((await api("/api/kitchen/board", { headers: KITCHEN })).status).toBe(200);
    expect((await api("/api/admin/check", { headers: ADMIN })).status).toBe(200);
  });
});

describe("admin", () => {
  it("closing a table clears its running total but keeps other tables", async () => {
    await order(5, [{ id: "butter-chicken", qty: 1 }]);
    await order(6, [{ id: "masala-chai", qty: 2 }]);
    await api("/api/tables/5/requests", { body: { type: "bill" } });
    expect((await api("/api/tables/5")).data.runningTotal).toBe(229);

    const res = await api("/api/admin/tables/5/close", { method: "POST", headers: ADMIN });
    expect(res.data).toEqual({ ok: true, closedOrders: 1 });

    const t5 = (await api("/api/tables/5")).data;
    expect(t5.runningTotal).toBe(0);
    expect(t5.orders).toEqual([]);
    expect(t5.pending.bill).toBe(false);
    expect((await api("/api/tables/6")).data.runningTotal).toBe(78);

    // The next guests at table 5 start fresh.
    await clearCooldown(5);
    await order(5, [{ id: "mango-lassi", qty: 1 }]);
    expect((await api("/api/tables/5")).data.runningTotal).toBe(59);
  });

  it("lists every table with its open total", async () => {
    await order(2, [{ id: "veg-biryani", qty: 1 }]);
    const tables = (await api("/api/admin/tables", { headers: ADMIN })).data;
    expect(tables).toHaveLength(12);
    expect(tables[1]).toEqual({ table: 2, openOrders: 1, unserved: 1, runningTotal: 195 });
    expect(tables[0].runningTotal).toBe(0);
  });

  it("summarises today's orders, sales and top items (closed tables included)", async () => {
    await order(1, [{ id: "garlic-naan", qty: 4 }, { id: "dal-tadka", qty: 1 }]);
    await order(2, [{ id: "garlic-naan", qty: 2 }, { id: "masala-chai", qty: 3 }]);
    await api("/api/admin/tables/1/close", { method: "POST", headers: ADMIN });
    const s = (await api("/api/admin/summary", { headers: ADMIN })).data;
    expect(s.orders).toBe(2);
    expect(s.sales).toBe(45 * 4 + 169 + 45 * 2 + 39 * 3);
    expect(s.topItems[0]).toEqual({ name: "Garlic Naan", qty: 6 });
    expect(s.topItems[1]).toEqual({ name: "Masala Chai", qty: 3 });
  });

  it("edits a menu item and validates the input", async () => {
    const ok = await api("/api/admin/menu/palak-paneer", {
      method: "PUT",
      headers: ADMIN,
      body: { name: "Palak Paneer Special", price: 199, soldOut: true, category: "Mains", veg: true, spice: 2 },
    });
    expect(ok.status).toBe(200);
    const item = (await api("/api/menu")).data.find((m: any) => m.id === "palak-paneer");
    expect(item).toMatchObject({ name: "Palak Paneer Special", price: 199, soldOut: true, spice: 2 });

    for (const body of [{ price: -1 }, { price: 9.5 }, { name: "" }, { category: "Pizza" }, { spice: 4 }, { veg: "yes" }]) {
      expect((await api("/api/admin/menu/palak-paneer", { method: "PUT", headers: ADMIN, body })).status).toBe(400);
    }
    expect((await api("/api/admin/menu/nope", { method: "PUT", headers: ADMIN, body: {} })).status).toBe(404);
  });

  it("reset demo data clears orders and restores the menu", async () => {
    await order(1, [{ id: "dal-tadka", qty: 1 }]);
    await api("/api/admin/menu/dal-tadka", { method: "PUT", headers: ADMIN, body: { price: 1 } });
    expect((await api("/api/admin/reset", { method: "POST", headers: ADMIN })).status).toBe(200);
    expect((await api("/api/tables/1")).data.orders).toEqual([]);
    expect((await api("/api/menu")).data.find((m: any) => m.id === "dal-tadka").price).toBe(169);
  });
});

describe("routing", () => {
  it("returns 404 for unknown API paths and 405 for wrong methods", async () => {
    expect((await api("/api/nope")).status).toBe(404);
    expect((await api("/api/menu", { method: "DELETE" })).status).toBe(405);
  });
});
