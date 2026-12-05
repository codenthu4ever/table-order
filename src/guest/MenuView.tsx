import { useEffect, useMemo, useRef, useState } from "react";
import { restaurant } from "../../saffron.config";
import type { MenuItem } from "../../shared/types";
import { Spice, VegDot } from "../components/common";
import { categoryColour, money } from "../format";
import type { Cart } from "./Cart";

interface Props {
  menu: MenuItem[];
  cart: Cart;
  setQty: (id: string, qty: number) => void;
}

const sectionId = (c: string) => `cat-${c.replace(/\W+/g, "-").toLowerCase()}`;

export function MenuView({ menu, cart, setQty }: Props) {
  const [vegOnly, setVegOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState<string>(restaurant.categories[0]);
  const barRef = useRef<HTMLDivElement>(null);

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const shown = menu.filter(
      (m) => (!vegOnly || m.veg) && (!q || m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)),
    );
    return restaurant.categories
      .map((c) => ({ category: c, items: shown.filter((m) => m.category === c) }))
      .filter((g) => g.items.length > 0);
  }, [menu, vegOnly, search]);

  // Highlight the category that is currently on screen.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.getAttribute("data-category") ?? "");
      },
      { rootMargin: "-140px 0px -60% 0px" },
    );
    document.querySelectorAll("[data-category]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [groups]);

  // Keep the active category chip in view.
  useEffect(() => {
    barRef.current?.querySelector(".active")?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [active]);

  const jumpTo = (c: string) => {
    const el = document.getElementById(sectionId(c));
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 120, behavior: "smooth" });
  };

  return (
    <>
      <div className="menu-tools">
        <div className="category-bar" ref={barRef} role="tablist" aria-label="Menu categories">
          {groups.map((g) => (
            <button key={g.category} className={active === g.category ? "active" : ""} onClick={() => jumpTo(g.category)}>
              {g.category}
            </button>
          ))}
        </div>
        <div className="filter-row">
          <input
            type="search"
            className="search"
            placeholder="Search the menu"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search the menu"
          />
          <label className="switch">
            <input type="checkbox" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} />
            <span className="track">
              <span className="thumb" />
            </span>
            Veg only
          </label>
        </div>
      </div>

      <main className="menu">
        {groups.length === 0 && <p className="empty">No dishes match your search.</p>}
        {groups.map((g) => (
          <section key={g.category} id={sectionId(g.category)} data-category={g.category}>
            <h2 className="category-title">{g.category}</h2>
            {g.items.map((item) => (
              <MenuCard key={item.id} item={item} qty={cart[item.id]?.qty ?? 0} setQty={setQty} />
            ))}
          </section>
        ))}
      </main>
    </>
  );
}

function MenuCard({ item, qty, setQty }: { item: MenuItem; qty: number; setQty: (id: string, qty: number) => void }) {
  return (
    <article className={`menu-card ${item.soldOut ? "sold-out" : ""} ${qty ? "in-cart" : ""}`}>
      <div className="tile" style={{ background: categoryColour[item.category] }} aria-hidden>
        {item.emoji}
      </div>
      <div className="menu-card-body">
        <div className="menu-card-title">
          <VegDot veg={item.veg} />
          <h3>{item.name}</h3>
          <Spice level={item.spice} />
        </div>
        <p className="desc">{item.description}</p>
        <div className="menu-card-foot">
          <span className="price">{money(item.price)}</span>
          {item.soldOut ? (
            <span className="badge-soldout">Sold out</span>
          ) : qty === 0 ? (
            <button className="btn-add" onClick={() => setQty(item.id, 1)} aria-label={`Add ${item.name}`}>
              Add
            </button>
          ) : (
            <Stepper qty={qty} onChange={(q) => setQty(item.id, q)} name={item.name} />
          )}
        </div>
      </div>
    </article>
  );
}

export function Stepper({ qty, onChange, name }: { qty: number; onChange: (qty: number) => void; name: string }) {
  return (
    <div className="stepper">
      <button onClick={() => onChange(qty - 1)} aria-label={`One less ${name}`}>
        −
      </button>
      <span aria-live="polite">{qty}</span>
      <button onClick={() => onChange(qty + 1)} disabled={qty >= 20} aria-label={`One more ${name}`}>
        +
      </button>
    </div>
  );
}
