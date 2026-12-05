import { restaurant } from "../saffron.config";

export const money = (amount: number) => `${amount.toLocaleString("en-GB")} ${restaurant.currency}`;

export function minutesSince(timestamp: number, now: number) {
  return Math.max(0, Math.floor((now - timestamp) / 60000));
}

export function timeOfDay(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/** A soft background colour for each category's emoji tiles. */
export const categoryColour: Record<string, string> = {
  Starters: "#fde7c8",
  Mains: "#fbd5c5",
  "Breads and Rice": "#f3e3b5",
  Desserts: "#f6d6e3",
  Drinks: "#d6ecdf",
};
