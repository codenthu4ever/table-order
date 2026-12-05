import { useEffect, type ReactNode } from "react";

export function VegDot({ veg }: { veg: boolean }) {
  return (
    <span className={`vegdot ${veg ? "veg" : "nonveg"}`} title={veg ? "Vegetarian" : "Non-vegetarian"} role="img" aria-label={veg ? "Vegetarian" : "Non-vegetarian"}>
      <span />
    </span>
  );
}

export function Spice({ level }: { level: number }) {
  if (!level) return null;
  const label = ["", "Mild", "Medium", "Hot"][level];
  return (
    <span className="spice" title={`${label} spice`} aria-label={`${label} spice`}>
      {"🌶️".repeat(level)}
    </span>
  );
}

export function Footer() {
  return <footer className="footer">Demo app. Orders are not real.</footer>;
}

export function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="notice-page">
      <div className="notice-card">
        <div className="notice-logo">S</div>
        <h1>{title}</h1>
        {children}
      </div>
      <Footer />
    </div>
  );
}

export function Toast({ message, kind = "info", onClose }: { message: string; kind?: "info" | "error"; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 4500);
    return () => clearTimeout(t);
  }, [message, onClose]);
  return (
    <div className={`toast ${kind}`} role={kind === "error" ? "alert" : "status"} onClick={onClose}>
      {message}
    </div>
  );
}
