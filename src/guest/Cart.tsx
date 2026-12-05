import { useState } from "react";
import type { MenuItem } from "../../shared/types";
import { VegDot } from "../components/common";
import { money } from "../format";
import { Stepper } from "./MenuView";

/** What the guest has picked: item id -> quantity and note. Prices are not stored here. */
export type Cart = Record<string, { qty: number; note: string }>;

interface Props {
  cart: Cart;
  menuById: Map<string, MenuItem>;
  total: number;
  sending: boolean;
  setQty: (id: string, qty: number) => void;
  setNote: (id: string, note: string) => void;
  onClose: () => void;
  onPlace: () => void;
}

export function CartSheet({ cart, menuById, total, sending, setQty, setNote, onClose, onPlace }: Props) {
  const [confirming, setConfirming] = useState(false);
  const lines = Object.entries(cart).filter(([id]) => menuById.has(id));

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Your order" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{confirming ? "Send this order?" : "Your order"}</h2>
          <button className="btn-text" onClick={onClose}>
            Close
          </button>
        </div>

        {lines.length === 0 ? (
          <p className="empty">Your order is empty.</p>
        ) : confirming ? (
          <div className="confirm">
            <ul className="confirm-list">
              {lines.map(([id, l]) => {
                const item = menuById.get(id)!;
                return (
                  <li key={id}>
                    <span>
                      {l.qty} × {item.name}
                      {l.note && <em> — {l.note}</em>}
                    </span>
                    <span>{money(item.price * l.qty)}</span>
                  </li>
                );
              })}
            </ul>
            <div className="sheet-total">
              <span>Total</span>
              <strong>{money(total)}</strong>
            </div>
            <p className="hint">The kitchen will start preparing your food straight away.</p>
            <div className="sheet-actions">
              <button className="btn-secondary" onClick={() => setConfirming(false)} disabled={sending}>
                Go back
              </button>
              <button className="btn-primary" onClick={onPlace} disabled={sending}>
                {sending ? "Sending…" : "Yes, send to kitchen"}
              </button>
            </div>
          </div>
        ) : (
          <>
            <ul className="cart-lines">
              {lines.map(([id, l]) => {
                const item = menuById.get(id)!;
                return (
                  <li key={id} className="cart-line">
                    <div className="cart-line-top">
                      <VegDot veg={item.veg} />
                      <span className="cart-name">{item.name}</span>
                      <Stepper qty={l.qty} onChange={(q) => setQty(id, q)} name={item.name} />
                      <span className="cart-price">{money(item.price * l.qty)}</span>
                    </div>
                    <input
                      className="note"
                      placeholder="Add a note (for example: less spicy)"
                      maxLength={100}
                      value={l.note}
                      onChange={(e) => setNote(id, e.target.value)}
                      aria-label={`Note for ${item.name}`}
                    />
                  </li>
                );
              })}
            </ul>
            <div className="sheet-total">
              <span>Total</span>
              <strong>{money(total)}</strong>
            </div>
            <button className="btn-primary wide" onClick={() => setConfirming(true)}>
              Place order
            </button>
          </>
        )}
      </div>
    </div>
  );
}
