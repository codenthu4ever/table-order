import { useCallback, useState } from "react";
import { restaurant } from "../../saffron.config";
import type { AdminTable, MenuItem, Summary } from "../../shared/types";
import { Footer, Toast } from "../components/common";
import { PinGate, staffApi } from "../components/PinGate";
import { money } from "../format";
import { usePoll } from "../usePoll";
import { MenuEditor } from "./MenuEditor";
import { QrSheet } from "./QrSheet";

export default function AdminApp() {
  return <PinGate role="admin" title="Admin">{(pin, logout) => <AdminScreen pin={pin} logout={logout} />}</PinGate>;
}

type Tab = "today" | "menu" | "qr";

export type Call = <T>(path: string, options?: { method?: string; body?: unknown }) => Promise<T>;

function AdminScreen({ pin, logout }: { pin: string; logout: () => void }) {
  const [tab, setTab] = useState<Tab>("today");
  const [toast, setToast] = useState<{ message: string; kind?: "info" | "error" } | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const call: Call = useCallback((path, options) => staffApi(pin, logout, path, options), [pin, logout]);
  const notify = useCallback((message: string, kind: "info" | "error" = "info") => setToast({ message, kind }), []);

  return (
    <div className="staff admin">
      <header className="staff-header no-print">
        <span className="brand">{restaurant.name}</span>
        <span className="title">Admin</span>
        <span className="spacer" />
        <nav className="admin-tabs" aria-label="Admin sections">
          {(
            [
              ["today", "Today"],
              ["menu", "Menu"],
              ["qr", "QR codes"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </nav>
        <button className="btn-text" onClick={logout}>
          Lock
        </button>
      </header>

      <main className="staff-main">
        {tab === "today" && <TodayTab call={call} notify={notify} />}
        {tab === "menu" && <MenuTab call={call} notify={notify} />}
        {tab === "qr" && <QrSheet />}
      </main>
      <div className="no-print">
        <Footer />
      </div>
      {toast && <Toast message={toast.message} kind={toast.kind} onClose={closeToast} />}
    </div>
  );
}

function TodayTab({ call, notify }: { call: Call; notify: (m: string, k?: "info" | "error") => void }) {
  const summary = usePoll(() => call<Summary>("/api/admin/summary"), 10000);
  const tables = usePoll(() => call<AdminTable[]>("/api/admin/tables"), restaurant.pollMs);

  async function closeTable(t: AdminTable) {
    const warning = t.unserved > 0 ? `\n\nNote: ${t.unserved} order(s) at this table are not served yet.` : "";
    if (!window.confirm(`Close table ${t.table}? This marks the bill of ${money(t.runningTotal)} as paid and clears the table for the next guests.${warning}`)) return;
    try {
      await call(`/api/admin/tables/${t.table}/close`, { body: {} });
      notify(`Table ${t.table} is closed and ready for new guests.`);
      void tables.refresh();
    } catch (err) {
      notify((err as Error).message, "error");
    }
  }

  async function reset() {
    if (!window.confirm("Reset demo data? This deletes ALL orders, waiter calls and bill requests, and restores the original menu. This cannot be undone.")) return;
    try {
      await call("/api/admin/reset", { body: {} });
      notify("Demo data has been reset.");
      void tables.refresh();
      void summary.refresh();
    } catch (err) {
      notify((err as Error).message, "error");
    }
  }

  const s = summary.data;
  return (
    <>
      <h2 className="section-title">Today’s summary</h2>
      <div className="stats">
        <div className="stat">
          <span>Orders</span>
          <strong>{s ? s.orders : "–"}</strong>
        </div>
        <div className="stat">
          <span>Total sales</span>
          <strong>{s ? money(s.sales) : "–"}</strong>
        </div>
        <div className="stat top-items">
          <span>Top 5 items</span>
          {s && s.topItems.length === 0 && <p className="muted">No orders yet today.</p>}
          <ol>
            {s?.topItems.map((t) => (
              <li key={t.name}>
                <span>{t.name}</span>
                <strong>{t.qty}</strong>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <h2 className="section-title">Tables</h2>
      <p className="hint">“Close table” marks the bill as paid and clears the table for the next guests.</p>
      <div className="table-grid">
        {tables.data?.map((t) => (
          <div key={t.table} className={`table-tile ${t.openOrders ? "busy" : ""}`}>
            <div className="table-tile-head">
              <strong>Table {t.table}</strong>
              {t.unserved > 0 && <span className="status-chip preparing">{t.unserved} in kitchen</span>}
            </div>
            <div className="table-tile-total">{t.openOrders ? money(t.runningTotal) : "Free"}</div>
            <div className="muted small">
              {t.openOrders} {t.openOrders === 1 ? "order" : "orders"}
            </div>
            <button className="btn-secondary" disabled={!t.openOrders} onClick={() => closeTable(t)}>
              Close table
            </button>
          </div>
        ))}
      </div>

      <div className="danger-zone">
        <div>
          <h3>Reset demo data</h3>
          <p className="hint">Deletes all orders and requests and restores the menu from the config file.</p>
        </div>
        <button className="btn-danger" onClick={reset}>
          Reset demo data
        </button>
      </div>
    </>
  );
}

function MenuTab({ call, notify }: { call: Call; notify: (m: string, k?: "info" | "error") => void }) {
  const menu = usePoll(() => call<MenuItem[]>("/api/menu"), 60000);
  if (!menu.data) return <p className="empty">{menu.error ? menu.error.message : "Loading the menu…"}</p>;
  return <MenuEditor items={menu.data} call={call} notify={notify} onSaved={() => void menu.refresh()} />;
}
