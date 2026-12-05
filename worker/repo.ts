// All database queries live here.
import { restaurant } from "../saffron.config";
import type {
  AdminTable,
  MenuItem,
  Order,
  OrderLine,
  OrderStatus,
  RequestType,
  ServiceRequest,
  Summary,
} from "../shared/types";

interface MenuRow {
  id: string;
  name: string;
  description: string;
  price: number;
  category: MenuItem["category"];
  veg: number;
  spice: number;
  sold_out: number;
  emoji: string;
}

const toMenuItem = (r: MenuRow): MenuItem => ({
  id: r.id,
  name: r.name,
  description: r.description,
  price: r.price,
  category: r.category,
  veg: r.veg === 1,
  spice: r.spice,
  soldOut: r.sold_out === 1,
  emoji: r.emoji,
});

export async function getMenu(db: D1Database): Promise<MenuItem[]> {
  const { results } = await db.prepare(`SELECT * FROM menu_items ORDER BY sort, name`).all<MenuRow>();
  return results.map(toMenuItem);
}

export async function getMenuItem(db: D1Database, id: string): Promise<MenuItem | null> {
  const row = await db.prepare(`SELECT * FROM menu_items WHERE id = ?`).bind(id).first<MenuRow>();
  return row ? toMenuItem(row) : null;
}

export async function updateMenuItem(db: D1Database, item: MenuItem): Promise<void> {
  await db
    .prepare(
      `UPDATE menu_items SET name = ?, description = ?, price = ?, category = ?, veg = ?, spice = ?, sold_out = ? WHERE id = ?`,
    )
    .bind(item.name, item.description, item.price, item.category, item.veg ? 1 : 0, item.spice, item.soldOut ? 1 : 0, item.id)
    .run();
}

/**
 * Claims the table's order slot. Returns false if the table ordered less than
 * `orderCooldownSeconds` ago. A single UPDATE makes this safe against double taps.
 */
export async function claimOrderSlot(db: D1Database, table: number, now: number): Promise<boolean> {
  const cutoff = now - restaurant.orderCooldownSeconds * 1000;
  const res = await db
    .prepare(`UPDATE table_state SET last_order_at = ? WHERE table_no = ? AND last_order_at <= ?`)
    .bind(now, table, cutoff)
    .run();
  return res.meta.changes === 1;
}

export async function insertOrder(
  db: D1Database,
  table: number,
  lines: OrderLine[],
  total: number,
  now: number,
): Promise<number> {
  // One batch = one transaction, so the order and its items are saved together.
  const insertLine = db.prepare(
    `INSERT INTO order_items (order_id, item_id, name, unit_price, qty, note, veg)
     VALUES ((SELECT MAX(id) FROM orders), ?, ?, ?, ?, ?, ?)`,
  );
  const results = await db.batch([
    db
      .prepare(`INSERT INTO orders (table_no, status, total, created_at, updated_at) VALUES (?, 'received', ?, ?, ?) RETURNING id`)
      .bind(table, total, now, now),
    ...lines.map((l) => insertLine.bind(l.itemId, l.name, l.unitPrice, l.qty, l.note, l.veg ? 1 : 0)),
  ]);
  return (results[0].results[0] as { id: number }).id;
}

interface OrderRow {
  id: number;
  table_no: number;
  status: OrderStatus;
  total: number;
  created_at: number;
  updated_at: number;
}
interface LineRow {
  order_id: number;
  item_id: string;
  name: string;
  unit_price: number;
  qty: number;
  note: string;
  veg: number;
}

async function withItems(db: D1Database, rows: OrderRow[]): Promise<Order[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const { results } = await db
    .prepare(`SELECT * FROM order_items WHERE order_id IN (${ids.map(() => "?").join(",")}) ORDER BY id`)
    .bind(...ids)
    .all<LineRow>();
  const byOrder = new Map<number, OrderLine[]>();
  for (const l of results) {
    const list = byOrder.get(l.order_id) ?? [];
    list.push({ itemId: l.item_id, name: l.name, unitPrice: l.unit_price, qty: l.qty, note: l.note, veg: l.veg === 1 });
    byOrder.set(l.order_id, list);
  }
  return rows.map((r) => ({
    id: r.id,
    table: r.table_no,
    status: r.status,
    total: r.total,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    items: byOrder.get(r.id) ?? [],
  }));
}

export async function getOrder(db: D1Database, id: number): Promise<Order | null> {
  const row = await db.prepare(`SELECT * FROM orders WHERE id = ?`).bind(id).first<OrderRow>();
  return row ? (await withItems(db, [row]))[0] : null;
}

/** Open (not yet paid) orders for one table only. */
export async function getTableOrders(db: D1Database, table: number): Promise<Order[]> {
  const { results } = await db
    .prepare(`SELECT * FROM orders WHERE table_no = ? AND closed_at IS NULL ORDER BY id`)
    .bind(table)
    .all<OrderRow>();
  return withItems(db, results);
}

/** Orders the kitchen still has to finish, oldest first. */
export async function getKitchenOrders(db: D1Database): Promise<Order[]> {
  const { results } = await db
    .prepare(`SELECT * FROM orders WHERE status IN ('received', 'preparing', 'ready') ORDER BY created_at, id`)
    .all<OrderRow>();
  return withItems(db, results);
}

/** Moves an order from `from` to `to`. Only succeeds if it is still at `from`. */
export async function setOrderStatus(
  db: D1Database,
  id: number,
  from: OrderStatus,
  to: OrderStatus,
  now: number,
): Promise<boolean> {
  const res = await db
    .prepare(`UPDATE orders SET status = ?, updated_at = ? WHERE id = ? AND status = ?`)
    .bind(to, now, id, from)
    .run();
  return res.meta.changes === 1;
}

interface RequestRow {
  id: number;
  table_no: number;
  type: RequestType;
  created_at: number;
}

export async function getOpenRequests(db: D1Database, table?: number): Promise<ServiceRequest[]> {
  const stmt =
    table === undefined
      ? db.prepare(`SELECT * FROM service_requests WHERE done_at IS NULL ORDER BY created_at, id`)
      : db.prepare(`SELECT * FROM service_requests WHERE done_at IS NULL AND table_no = ? ORDER BY id`).bind(table);
  const { results } = await stmt.all<RequestRow>();
  return results.map((r) => ({ id: r.id, table: r.table_no, type: r.type, createdAt: r.created_at }));
}

/** Adds a waiter call or bill request, unless the same one is already waiting. */
export async function addRequest(db: D1Database, table: number, type: RequestType, now: number): Promise<void> {
  await db
    .prepare(
      `INSERT INTO service_requests (table_no, type, created_at)
       SELECT ?, ?, ? WHERE NOT EXISTS (
         SELECT 1 FROM service_requests WHERE table_no = ? AND type = ? AND done_at IS NULL
       )`,
    )
    .bind(table, type, now, table, type)
    .run();
}

export async function markRequestDone(db: D1Database, id: number, now: number): Promise<boolean> {
  const res = await db
    .prepare(`UPDATE service_requests SET done_at = ? WHERE id = ? AND done_at IS NULL`)
    .bind(now, id)
    .run();
  return res.meta.changes === 1;
}

/** Marks the bill as paid: the table's orders and requests are closed and its total goes back to 0. */
export async function closeTable(db: D1Database, table: number, now: number): Promise<number> {
  const [orders] = await db.batch([
    db.prepare(`UPDATE orders SET closed_at = ? WHERE table_no = ? AND closed_at IS NULL`).bind(now, table),
    db.prepare(`UPDATE service_requests SET done_at = ? WHERE table_no = ? AND done_at IS NULL`).bind(now, table),
  ]);
  return orders.meta.changes;
}

export async function getAdminTables(db: D1Database): Promise<AdminTable[]> {
  const { results } = await db
    .prepare(
      `SELECT table_no,
              COUNT(*) AS open_orders,
              SUM(CASE WHEN status != 'served' THEN 1 ELSE 0 END) AS unserved,
              SUM(total) AS running_total
       FROM orders WHERE closed_at IS NULL GROUP BY table_no`,
    )
    .all<{ table_no: number; open_orders: number; unserved: number; running_total: number }>();
  const byTable = new Map(results.map((r) => [r.table_no, r]));
  return Array.from({ length: restaurant.tables }, (_, i) => {
    const r = byTable.get(i + 1);
    return {
      table: i + 1,
      openOrders: r?.open_orders ?? 0,
      unserved: r?.unserved ?? 0,
      runningTotal: r?.running_total ?? 0,
    };
  });
}

export async function getSummary(db: D1Database, since: number): Promise<Summary> {
  const [totals, top] = await db.batch([
    db.prepare(`SELECT COUNT(*) AS orders, COALESCE(SUM(total), 0) AS sales FROM orders WHERE created_at >= ?`).bind(since),
    db
      .prepare(
        `SELECT oi.name AS name, SUM(oi.qty) AS qty
         FROM order_items oi JOIN orders o ON o.id = oi.order_id
         WHERE o.created_at >= ?
         GROUP BY oi.item_id ORDER BY qty DESC, oi.name LIMIT 5`,
      )
      .bind(since),
  ]);
  const t = totals.results[0] as { orders: number; sales: number };
  return { orders: t.orders, sales: t.sales, topItems: top.results as { name: string; qty: number }[] };
}
