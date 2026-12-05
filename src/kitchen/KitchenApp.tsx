import { useCallback, useEffect, useRef, useState } from "react";
import { restaurant } from "../../saffron.config";
import { STATUS_LABELS, type KitchenBoard, type Order, type OrderStatus, type ServiceRequest } from "../../shared/types";
import { Footer, Toast, VegDot } from "../components/common";
import { PinGate, staffApi } from "../components/PinGate";
import { minutesSince } from "../format";
import { usePoll } from "../usePoll";
import { chime, soundReady, unlockSound } from "./sound";

export default function KitchenApp() {
  return (
    <PinGate role="kitchen" title="Kitchen" onLogin={unlockSound}>
      {(pin, logout) => <KitchenBoardScreen pin={pin} logout={logout} />}
    </PinGate>
  );
}

const NEXT_ACTION: Record<OrderStatus, string | null> = {
  received: "Start preparing",
  preparing: "Mark ready",
  ready: "Mark served",
  served: null,
};

/** Card colour by age: amber after 10 minutes, red after 20. */
export function ageLevel(minutes: number): "fresh" | "amber" | "red" {
  if (minutes >= restaurant.redAfterMinutes) return "red";
  if (minutes >= restaurant.amberAfterMinutes) return "amber";
  return "fresh";
}

function KitchenBoardScreen({ pin, logout }: { pin: string; logout: () => void }) {
  const poll = usePoll(() => staffApi<KitchenBoard>(pin, logout, "/api/kitchen/board"), restaurant.pollMs);
  const board = poll.data;
  const [toast, setToast] = useState<string | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const [busy, setBusy] = useState<Set<number>>(new Set());
  const [soundOn, setSoundOn] = useState(soundReady());

  // Keep the "minutes ago" counters moving between polls, using the server's clock.
  const [clockSkew, setClockSkew] = useState(0);
  const [, tick] = useState(0);
  useEffect(() => {
    if (board) setClockSkew(board.serverNow - Date.now());
  }, [board]);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 15000);
    return () => clearInterval(t);
  }, []);
  const now = Date.now() + clockSkew;

  // Spot new orders and requests: play a chime and highlight them.
  const seenOrders = useRef<Set<number> | null>(null);
  const seenRequests = useRef<Set<number> | null>(null);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  useEffect(() => {
    if (!board) return;
    const orderIds = new Set(board.orders.map((o) => o.id));
    const requestIds = new Set(board.requests.map((r) => r.id));
    if (seenOrders.current && seenRequests.current) {
      const newOrders = board.orders.filter((o) => !seenOrders.current!.has(o.id)).map((o) => o.id);
      const newRequests = board.requests.some((r) => !seenRequests.current!.has(r.id));
      if (newOrders.length) {
        chime("order");
        setFresh((f) => new Set([...f, ...newOrders]));
        setTimeout(() => setFresh((f) => new Set([...f].filter((id) => !newOrders.includes(id)))), 10000);
      } else if (newRequests) {
        chime("request");
      }
    }
    seenOrders.current = orderIds;
    seenRequests.current = requestIds;
  }, [board]);

  async function advance(order: Order) {
    setBusy((b) => new Set(b).add(order.id));
    try {
      await staffApi(pin, logout, `/api/kitchen/orders/${order.id}/status`, { body: {} });
      await poll.refresh();
    } catch (err) {
      setToast((err as Error).message);
      await poll.refresh();
    } finally {
      setBusy((b) => {
        const next = new Set(b);
        next.delete(order.id);
        return next;
      });
    }
  }

  async function done(req: ServiceRequest) {
    try {
      await staffApi(pin, logout, `/api/kitchen/requests/${req.id}/done`, { body: {} });
      await poll.refresh();
    } catch (err) {
      setToast((err as Error).message);
    }
  }

  return (
    <div className="staff kitchen">
      <header className="staff-header">
        <span className="brand">{restaurant.name}</span>
        <span className="title">Kitchen</span>
        <span className="spacer" />
        {board && (
          <span className="kitchen-count">
            {board.orders.length} open {board.orders.length === 1 ? "order" : "orders"}
          </span>
        )}
        {!soundOn && (
          <button
            className="btn-sound"
            onClick={() => {
              unlockSound();
              setTimeout(() => {
                setSoundOn(soundReady());
                chime("order");
              }, 100);
            }}
          >
            🔔 Turn on sound
          </button>
        )}
        <button className="btn-text" onClick={logout}>
          Lock
        </button>
      </header>

      {poll.error && <p className="offline staff-offline">{poll.error.message} Retrying…</p>}

      <section className="request-strip" aria-label="Waiter calls and bill requests">
        {board && board.requests.length === 0 && <span className="muted">No waiter calls or bill requests.</span>}
        {board?.requests.map((r) => (
          <div key={r.id} className={`request-chip ${r.type}`}>
            <span className="request-icon" aria-hidden>
              {r.type === "waiter" ? "🙋" : "🧾"}
            </span>
            <span>
              <strong>Table {r.table}</strong> {r.type === "waiter" ? "is calling a waiter" : "wants the bill"}
              <span className="muted"> · {minutesAgo(minutesSince(r.createdAt, now))}</span>
            </span>
            <button className="btn-done" onClick={() => done(r)}>
              Done
            </button>
          </div>
        ))}
      </section>

      <main className="board">
        {!board && !poll.error && <p className="empty">Loading orders…</p>}
        {board && board.orders.length === 0 && (
          <div className="empty board-empty">
            <div className="big-emoji">🍽️</div>
            <p>No open orders. New orders will appear here by themselves.</p>
          </div>
        )}
        {board?.orders.map((o) => {
          const mins = minutesSince(o.createdAt, now);
          const action = NEXT_ACTION[o.status];
          return (
            <article key={o.id} className={`ticket age-${ageLevel(mins)} ${fresh.has(o.id) ? "new" : ""}`}>
              <div className="ticket-head">
                <div className="ticket-table">
                  <span>Table</span>
                  <strong>{o.table}</strong>
                </div>
                <div className="ticket-meta">
                  <span className={`status-chip ${o.status}`}>{STATUS_LABELS[o.status]}</span>
                  <span className="ticket-age">{minutesAgo(mins)}</span>
                  <span className="muted">Order #{o.id}</span>
                </div>
              </div>
              {fresh.has(o.id) && <div className="new-banner">New order</div>}
              <ul className="ticket-lines">
                {o.items.map((l, i) => (
                  <li key={i}>
                    <span className="ticket-qty">{l.qty}×</span>
                    <VegDot veg={l.veg} />
                    <span className="ticket-name">
                      {l.name}
                      {l.note && <span className="ticket-note">⚠ {l.note}</span>}
                    </span>
                  </li>
                ))}
              </ul>
              {action && (
                <button className={`btn-advance from-${o.status}`} onClick={() => advance(o)} disabled={busy.has(o.id)}>
                  {busy.has(o.id) ? "Saving…" : action}
                </button>
              )}
            </article>
          );
        })}
      </main>
      <Footer />
      {toast && <Toast message={toast} kind="error" onClose={closeToast} />}
    </div>
  );
}

function minutesAgo(m: number) {
  if (m === 0) return "just now";
  return m === 1 ? "1 minute ago" : `${m} minutes ago`;
}
