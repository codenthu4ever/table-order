import { restaurant } from "../saffron.config";
import { ensureDb } from "./db";
import type { Env } from "./env";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/config") return Response.json(restaurant);
    if (url.pathname === "/api/menu") {
      await ensureDb(env.DB);
      const { results } = await env.DB.prepare(`SELECT * FROM menu_items ORDER BY sort`).all();
      return Response.json(results);
    }
    return Response.json({ error: "Not found." }, { status: 404 });
  },
} satisfies ExportedHandler<Env>;
