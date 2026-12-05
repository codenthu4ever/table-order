// Types shared by the Worker (server) and the React app.
import type { Category } from "../saffron.config";

export const STATUSES = ["received", "preparing", "ready", "served"] as const;
export type OrderStatus = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  received: "Received",
  preparing: "Preparing",
  ready: "Ready",
  served: "Served",
};

export type RequestType = "waiter" | "bill";

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: Category;
  veg: boolean;
  spice: number;
  soldOut: boolean;
  emoji: string;
}

export interface OrderLine {
  itemId: string;
  name: string;
  unitPrice: number;
  qty: number;
  note: string;
  veg: boolean;
}

export interface Order {
  id: number;
  table: number;
  status: OrderStatus;
  total: number;
  createdAt: number;
  updatedAt: number;
  items: OrderLine[];
}

export interface ServiceRequest {
  id: number;
  table: number;
  type: RequestType;
  createdAt: number;
}

export interface TableView {
  table: number;
  orders: Order[];
  runningTotal: number;
  pending: { waiter: boolean; bill: boolean };
  serverNow: number;
}

export interface KitchenBoard {
  orders: Order[];
  requests: ServiceRequest[];
  serverNow: number;
}

export interface AdminTable {
  table: number;
  openOrders: number;
  unserved: number;
  runningTotal: number;
}

export interface Summary {
  orders: number;
  sales: number;
  topItems: { name: string; qty: number }[];
}

/** Body sent by the phone when placing an order. Prices are never sent. */
export interface PlaceOrderBody {
  table: number;
  items: { id: string; qty: number; note?: string }[];
}
