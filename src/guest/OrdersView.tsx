import { STATUSES, STATUS_LABELS, type Order, type TableView } from "../../shared/types";
import { VegDot } from "../components/common";
import { money, timeOfDay } from "../format";

interface Props {
  view: TableView | null;
  error: Error | null;
  changed: Set<number>;
  onRequest: (type: "waiter" | "bill") => void;
  onBrowse: () => void;
}

export function OrdersView({ view, error, changed, onRequest, onBrowse }: Props) {
  return (
    <main className="orders">
      <div className="service-buttons">
        <button className="btn-service" onClick={() => onRequest("waiter")} disabled={view?.pending.waiter}>
          <span aria-hidden>🙋</span>
          {view?.pending.waiter ? "Waiter is coming" : "Call waiter"}
        </button>
        <button className="btn-service" onClick={() => onRequest("bill")} disabled={view?.pending.bill}>
          <span aria-hidden>🧾</span>
          {view?.pending.bill ? "Bill requested" : "Ask for the bill"}
        </button>
      </div>

      <div className="running-total">
        <span>Table total so far</span>
        <strong>{money(view?.runningTotal ?? 0)}</strong>
      </div>

      {error && <p className="offline">{error.message}</p>}

      {!view ? (
        <p className="empty">Loading your orders…</p>
      ) : view.orders.length === 0 ? (
        <div className="empty">
          <p>You have not ordered anything yet.</p>
          <button className="btn-primary" onClick={onBrowse}>
            Browse the menu
          </button>
        </div>
      ) : (
        <>
          {[...view.orders].reverse().map((o) => (
            <OrderCard key={o.id} order={o} highlight={changed.has(o.id)} />
          ))}
          <button className="btn-secondary wide" onClick={onBrowse}>
            Order more
          </button>
        </>
      )}
      <p className="hint center">This page updates by itself.</p>
    </main>
  );
}

function OrderCard({ order, highlight }: { order: Order; highlight: boolean }) {
  const step = STATUSES.indexOf(order.status);
  return (
    <article className={`order-card status-${order.status} ${highlight ? "flash" : ""}`}>
      <div className="order-card-head">
        <div>
          <strong>Order #{order.id}</strong>
          <span className="muted"> · {timeOfDay(order.createdAt)}</span>
        </div>
        <span className={`status-chip ${order.status}`}>{STATUS_LABELS[order.status]}</span>
      </div>
      <ol className="progress" aria-label={`Status: ${STATUS_LABELS[order.status]}`}>
        {STATUSES.map((s, i) => (
          <li key={s} className={i <= step ? "done" : ""}>
            <span className="dot" />
            <span className="label">{STATUS_LABELS[s]}</span>
          </li>
        ))}
      </ol>
      <ul className="order-lines">
        {order.items.map((l, i) => (
          <li key={i}>
            <VegDot veg={l.veg} />
            <span className="qty">{l.qty}×</span>
            <span className="name">
              {l.name}
              {l.note && <em className="line-note">“{l.note}”</em>}
            </span>
            <span className="amount">{money(l.unitPrice * l.qty)}</span>
          </li>
        ))}
      </ul>
      <div className="order-total">
        <span>Order total</span>
        <strong>{money(order.total)}</strong>
      </div>
    </article>
  );
}
