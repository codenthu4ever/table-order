import { restaurant } from "../../saffron.config";

/** Reads ?table=5 from the link. Returns null unless it is a valid table number. */
export function tableFromUrl(search: string, tables = restaurant.tables): number | null {
  const raw = new URLSearchParams(search).get("table");
  if (!raw || !/^\d{1,3}$/.test(raw.trim())) return null;
  const n = Number(raw);
  return n >= 1 && n <= tables ? n : null;
}
