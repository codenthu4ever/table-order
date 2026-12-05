import { restaurant } from "../saffron.config";
import { Notice } from "./components/common";
import GuestApp from "./guest/GuestApp";

export default function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/") return <GuestApp />;
  return (
    <Notice title="Page not found">
      <p>This page does not exist at {restaurant.name}.</p>
    </Notice>
  );
}
