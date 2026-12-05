import { useEffect, useState } from "react";
import { restaurant } from "../../saffron.config";
import type { MenuItem } from "../../shared/types";
import { VegDot } from "../components/common";
import { categoryColour } from "../format";
import type { Call } from "./AdminApp";

interface Props {
  items: MenuItem[];
  call: Call;
  notify: (message: string, kind?: "info" | "error") => void;
  onSaved: () => void;
}

export function MenuEditor({ items, call, notify, onSaved }: Props) {
  const [filter, setFilter] = useState("");
  const q = filter.trim().toLowerCase();
  const shown = items.filter((i) => !q || i.name.toLowerCase().includes(q));

  return (
    <>
      <div className="menu-editor-head">
        <h2 className="section-title">Menu</h2>
        <input className="search" placeholder="Find a dish" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Find a dish" />
      </div>
      <p className="hint">Change a dish and press Save. “Sold out” is saved straight away. Guests see changes within a minute.</p>
      {restaurant.categories.map((cat) => {
        const list = shown.filter((i) => i.category === cat);
        if (!list.length) return null;
        return (
          <section key={cat}>
            <h3 className="editor-cat">{cat}</h3>
            {list.map((item) => (
              <EditorRow key={item.id} item={item} call={call} notify={notify} onSaved={onSaved} />
            ))}
          </section>
        );
      })}
    </>
  );
}

function EditorRow({ item, call, notify, onSaved }: { item: MenuItem; call: Call; notify: Props["notify"]; onSaved: () => void }) {
  const [draft, setDraft] = useState(item);
  const [soldOut, setSoldOut] = useState(item.soldOut);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setDraft(item);
    setSoldOut(item.soldOut);
  }, [item]);

  const dirty =
    draft.name !== item.name ||
    draft.description !== item.description ||
    draft.price !== item.price ||
    draft.category !== item.category ||
    draft.veg !== item.veg ||
    draft.spice !== item.spice;

  async function save(changes: Partial<MenuItem>) {
    setSaving(true);
    try {
      await call(`/api/admin/menu/${encodeURIComponent(item.id)}`, { method: "PUT", body: changes });
      notify(
        changes.soldOut === undefined
          ? `Saved ${changes.name ?? item.name}.`
          : `${item.name} is now ${changes.soldOut ? "sold out" : "available"}.`,
      );
      onSaved();
    } catch (err) {
      notify((err as Error).message, "error");
      setDraft(item);
      setSoldOut(item.soldOut);
    } finally {
      setSaving(false);
    }
  }

  const set = <K extends keyof MenuItem>(key: K, value: MenuItem[K]) => setDraft((d) => ({ ...d, [key]: value }));

  return (
    <div className={`editor-row ${soldOut ? "is-sold-out" : ""}`}>
      <div className="tile small" style={{ background: categoryColour[draft.category] }} aria-hidden>
        {item.emoji}
      </div>
      <div className="editor-fields">
        <div className="editor-line">
          <label className="field grow">
            <span>Name</span>
            <input value={draft.name} maxLength={60} onChange={(e) => set("name", e.target.value)} />
          </label>
          <label className="field price-field">
            <span>Price ({restaurant.currency})</span>
            <input
              type="number"
              min={0}
              max={10000}
              step={1}
              value={Number.isFinite(draft.price) ? draft.price : ""}
              onChange={(e) => set("price", e.target.value === "" ? NaN : Math.round(Number(e.target.value)))}
            />
          </label>
          <label className="field">
            <span>Category</span>
            <select value={draft.category} onChange={(e) => set("category", e.target.value as MenuItem["category"])}>
              {restaurant.categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Spice</span>
            <select value={draft.spice} onChange={(e) => set("spice", Number(e.target.value))}>
              <option value={0}>0 – none</option>
              <option value={1}>1 – mild</option>
              <option value={2}>2 – medium</option>
              <option value={3}>3 – hot</option>
            </select>
          </label>
        </div>
        <label className="field">
          <span>Description</span>
          <input value={draft.description} maxLength={200} onChange={(e) => set("description", e.target.value)} />
        </label>
        <div className="editor-line editor-actions">
          <label className="check">
            <input type="checkbox" checked={draft.veg} onChange={(e) => set("veg", e.target.checked)} />
            <VegDot veg={draft.veg} /> {draft.veg ? "Veg" : "Non-veg"}
          </label>
          <label className="check sold">
            <input
              type="checkbox"
              checked={soldOut}
              disabled={saving}
              onChange={(e) => {
                setSoldOut(e.target.checked);
                void save({ soldOut: e.target.checked });
              }}
            />
            Sold out
          </label>
          <span className="spacer" />
          {dirty && (
            <button className="btn-text" onClick={() => setDraft(item)} disabled={saving}>
              Undo
            </button>
          )}
          <button
            className="btn-primary"
            disabled={!dirty || saving}
            onClick={() =>
              save({
                name: draft.name,
                description: draft.description,
                price: draft.price,
                category: draft.category,
                veg: draft.veg,
                spice: draft.spice,
              })
            }
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
