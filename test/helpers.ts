import { env, SELF } from "cloudflare:test";
import { resetDemoData } from "../worker/db";

export const KITCHEN = { "X-Pin": "test-kitchen-1111" };
export const ADMIN = { "X-Pin": "test-admin-2222" };

export async function api(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const res = await SELF.fetch(`https://example.com${path}`, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"),
    headers: { "Content-Type": "application/json", ...init.headers },
    body: init.body === undefined ? undefined : typeof init.body === "string" ? init.body : JSON.stringify(init.body),
  });
  const data = (await res.json()) as any;
  return { status: res.status, data };
}

/** Fresh menu, no orders, and no order cooldowns. */
export async function freshDb() {
  await resetDemoData(env.DB);
}

/** Lets a table order again straight away (skips the cooldown). */
export async function clearCooldown(table: number) {
  await env.DB.prepare(`UPDATE table_state SET last_order_at = 0 WHERE table_no = ?`).bind(table).run();
}

export { env };
