import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { restaurant } from "../../saffron.config";
import type { MenuItem, Order, TableView } from "../../shared/types";
import { api } from "../api";
import { Footer, Notice, Toast } from "../components/common";
import { money } from "../format";
import { usePoll } from "../usePoll";
import { CartSheet, type Cart } from "./Cart";
import { MenuView } from "./MenuView";
import { OrdersView } from "./OrdersView";

/** Reads ?table=5 from the link. Returns null unless it is a valid table number. */
export function tableFromUrl(search: string): number | null {
  const raw = new URLSearchParams(search).get("table");
  if (!raw || !/^\d{1,3}$/.test(raw.trim())) return null;
  const n = Number(raw);
  return n >= 1 && n <= restaurant.tables ? n : null;
}

export default function GuestApp() {
  const table = tableFromUrl(window.location.search);
  if (table === null) {
    return (
      <Notice title={`Welcome to ${restaurant.name}`}>
        <p>We could not tell which table you are at.</p>
        <p>Please scan the QR code on your table again, or ask a member of staff for help.</p>
      </Notice>
    );
  }
  return <GuestScreen table={table} />;
}

function loadCart(table: number): Cart {
  try {
    const saved = JSON.parse(localStorage.getItem(`cart-${table}`) ?? "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

function GuestScreen({ table }: { table: number }) {
  const [tab, setTab] = useState<"menu" | "orders">("menu");
  const [cart, setCart] = useState<Cart>(() => loadCart(table));
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; kind?: "info" | "error" } | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => localStorage.setItem(`cart-${table}`, JSON.stringify(cart)), [cart, table]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // The menu changes rarely (sold out, prices), so check it every 30 seconds.
  const menuPoll = usePoll(() => api<MenuItem[]>("/api/menu"), 30000);
  const tablePoll = usePoll(() => api<TableView>(`/api/tables/${table}`), restaurant.pollMs);
  const menu = menuPoll.data;
  const view = tablePoll.data;

  // Drop cart lines that are no longer orderable (sold out or removed).
  const menuById = useMemo(() => new Map((menu ?? []).map((m) => [m.id, m])), [menu]);
  useEffect(() => {
    if (!menu) return;
    setCart((c) => {
      const keep = Object.fromEntries(Object.entries(c).filter(([id]) => menuById.get(id) && !menuById.get(id)!.soldOut));
      return Object.keys(keep).length === Object.keys(c).length ? c : keep;
    });
  }, [menu, menuById]);

  // Tell the guest when one of their orders changes status.
  const lastStatuses = useRef<Map<number, string>>(new Map());
  const [changed, setChanged] = useState<Set<number>>(new Set());
  useEffect(() => {
    if (!view) return;
    const updated = new Set<number>();
    for (const o of view.orders) {
      const before = lastStatuses.current.get(o.id);
      if (before && before !== o.status) updated.add(o.id);
      lastStatuses.current.set(o.id, o.status);
    }
    if (updated.size) {
      setChanged(updated);
      const ready = view.orders.find((o) => updated.has(o.id) && o.status === "ready");
      if (ready) setToast({ message: `Order #${ready.id} is ready!` });
      const t = setTimeout(() => setChanged(new Set()), 3000);
      return () => clearTimeout(t);
    }
  }, [view]);

  const setQty = useCallback((id: string, qty: number) => {
    setCart((c) => {
      const next = { ...c };
      if (qty <= 0) delete next[id];
      else next[id] = { qty: Math.min(qty, 20), note: c[id]?.note ?? "" };
      return next;
    });
  }, []);
  const setNote = useCallback((id: string, note: string) => {
    setCart((c) => (c[id] ? { ...c, [id]: { ...c[id], note: note.slice(0, 100) } } : c));
  }, []);

  const cartCount = Object.values(cart).reduce((n, l) => n + l.qty, 0);
  const cartTotal = Object.entries(cart).reduce((sum, [id, l]) => sum + (menuById.get(id)?.price ?? 0) * l.qty, 0);

  async function placeOrder() {
    setSending(true);
    try {
      const order = await api<Order>("/api/orders", {
        body: { table, items: Object.entries(cart).map(([id, l]) => ({ id, qty: l.qty, note: l.note })) },
      });
      setCart({});
      setCartOpen(false);
      setTab("orders");
      setToast({ message: `Thank you! Order #${order.id} has been sent to the kitchen.` });
      void tablePoll.refresh();
    } catch (err) {
      setToast({ message: (err as Error).message, kind: "error" });
      void menuPoll.refresh();
    } finally {
      setSending(false);
    }
  }

  async function sendRequest(type: "waiter" | "bill") {
    try {
      await api(`/api/tables/${table}/requests`, { body: { type } });
      setToast({ message: type === "waiter" ? "A waiter will be with you shortly." : "Your bill is on its way." });
      void tablePoll.refresh();
    } catch (err) {
      setToast({ message: (err as Error).message, kind: "error" });
    }
  }

  const openOrders = view?.orders.filter((o) => o.status !== "served").length ?? 0;

  return (
    <div className="guest">
      <header className="guest-header">
        <div>
          <div className="brand">{restaurant.name}</div>
          <div className="brand-sub">{restaurant.tagline}</div>
        </div>
        <div className="table-badge" aria-label={`Table ${table}`}>
          <span>Table</span>
          <strong>{table}</strong>
        </div>
      </header>

      <nav className="guest-tabs" aria-label="Sections">
        <button className={tab === "menu" ? "active" : ""} onClick={() => setTab("menu")}>
          Menu
        </button>
        <button className={tab === "orders" ? "active" : ""} onClick={() => setTab("orders")}>
          My orders
          {openOrders > 0 && <span className="pill">{openOrders}</span>}
        </button>
      </nav>

      {tab === "menu" ? (
        menu ? (
          <MenuView menu={menu} cart={cart} setQty={setQty} />
        ) : menuPoll.error ? (
          <p className="empty">{menuPoll.error.message}</p>
        ) : (
          <p className="empty">Loading the menu…</p>
        )
      ) : (
        <OrdersView view={view} error={tablePoll.error} changed={changed} onRequest={sendRequest} onBrowse={() => setTab("menu")} />
      )}

      <Footer />

      {cartCount > 0 && !cartOpen && (
        <button className="cart-bar" onClick={() => setCartOpen(true)}>
          <span className="cart-count">{cartCount}</span>
          <span>View order</span>
          <strong>{money(cartTotal)}</strong>
        </button>
      )}

      {cartOpen && (
        <CartSheet
          cart={cart}
          menuById={menuById}
          total={cartTotal}
          sending={sending}
          setQty={setQty}
          setNote={setNote}
          onClose={() => setCartOpen(false)}
          onPlace={placeOrder}
        />
      )}

      {toast && <Toast message={toast.message} kind={toast.kind} onClose={() => setToast(null)} />}
    </div>
  );
}
