import { menu, restaurant } from "../saffron.config";

/**
 * The database sets itself up: tables are created and the menu is loaded
 * the first time the Worker talks to an empty database. This works the same
 * locally (npm run dev) and on Cloudflare, so no migration step is needed.
 */
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS menu_items (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    price INTEGER NOT NULL,
    category TEXT NOT NULL,
    veg INTEGER NOT NULL,
    spice INTEGER NOT NULL DEFAULT 0,
    sold_out INTEGER NOT NULL DEFAULT 0,
    emoji TEXT NOT NULL DEFAULT '',
    sort INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    table_no INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'received',
    total INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    closed_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS idx_orders_table_open ON orders (table_no, closed_at)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_created ON orders (created_at)`,
  `CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL,
    name TEXT NOT NULL,
    unit_price INTEGER NOT NULL,
    qty INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    veg INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id)`,
  `CREATE TABLE IF NOT EXISTS service_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    table_no INTEGER NOT NULL,
    type TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    done_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS idx_requests_open ON service_requests (done_at)`,
  `CREATE TABLE IF NOT EXISTS table_state (
    table_no INTEGER PRIMARY KEY,
    last_order_at INTEGER NOT NULL DEFAULT 0
  )`,
];

function seedStatements(db: D1Database): D1PreparedStatement[] {
  const insertItem = db.prepare(
    `INSERT OR IGNORE INTO menu_items (id, name, description, price, category, veg, spice, sold_out, emoji, sort)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertTable = db.prepare(`INSERT OR IGNORE INTO table_state (table_no, last_order_at) VALUES (?, 0)`);
  return [
    ...menu.map((m, i) =>
      insertItem.bind(m.id, m.name, m.description, m.price, m.category, m.veg ? 1 : 0, m.spice, m.soldOut ? 1 : 0, m.emoji, i),
    ),
    ...Array.from({ length: restaurant.tables }, (_, i) => insertTable.bind(i + 1)),
  ];
}

let ready: Promise<void> | null = null;
let readyFor: D1Database | null = null;

/** Make sure tables exist and the menu is loaded. Runs once per Worker instance. */
export function ensureDb(db: D1Database): Promise<void> {
  if (!ready || readyFor !== db) {
    readyFor = db;
    ready = (async () => {
      const found = await db
        .prepare(`SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'table_state'`)
        .first<{ n: number }>();
      if (found?.n) {
        const seeded = await db.prepare(`SELECT COUNT(*) AS n FROM table_state`).first<{ n: number }>();
        if (seeded?.n) return;
      }
      await db.batch(SCHEMA.map((s) => db.prepare(s)));
      await db.batch(seedStatements(db));
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

/** Wipe all orders and requests and reload the menu from saffron.config.ts. */
export async function resetDemoData(db: D1Database): Promise<void> {
  await db.batch([
    ...SCHEMA.map((s) => db.prepare(s)),
    db.prepare(`DELETE FROM order_items`),
    db.prepare(`DELETE FROM orders`),
    db.prepare(`DELETE FROM service_requests`),
    db.prepare(`DELETE FROM menu_items`),
    db.prepare(`DELETE FROM table_state`),
    ...seedStatements(db),
  ]);
}
