import { restaurant } from "../../saffron.config";

/** Card colour by age: amber after 10 minutes, red after 20. */
export function ageLevel(minutes: number): "fresh" | "amber" | "red" {
  if (minutes >= restaurant.redAfterMinutes) return "red";
  if (minutes >= restaurant.amberAfterMinutes) return "amber";
  return "fresh";
}
