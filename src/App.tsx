import { lazy, Suspense } from "react";
import { restaurant } from "../saffron.config";
import { Notice } from "./components/common";
import GuestApp from "./guest/GuestApp";

// Staff screens are loaded only when opened, so guests download less.
const KitchenApp = lazy(() => import("./kitchen/KitchenApp"));
const AdminApp = lazy(() => import("./admin/AdminApp"));

export default function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/") return <GuestApp />;
  if (path === "/kitchen" || path === "/admin") {
    document.title = `${path === "/kitchen" ? "Kitchen" : "Admin"} · ${restaurant.name}`;
    return (
      <Suspense fallback={<p className="empty">Loading…</p>}>{path === "/kitchen" ? <KitchenApp /> : <AdminApp />}</Suspense>
    );
  }
  return (
    <Notice title="Page not found">
      <p>This page does not exist at {restaurant.name}.</p>
      <p>
        <a href="/?table=1">Go to the menu</a>
      </p>
    </Notice>
  );
}
