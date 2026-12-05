import { useState, type FormEvent, type ReactNode } from "react";
import { restaurant } from "../../saffron.config";
import { api, ApiError } from "../api";
import { Footer } from "./common";

interface Props {
  role: "kitchen" | "admin";
  title: string;
  /** Called with the PIN on login, from a button press (so the page may also start sound). */
  onLogin?: () => void;
  children: (pin: string, logout: () => void) => ReactNode;
}

const checkPath = { kitchen: "/api/kitchen/board", admin: "/api/admin/check" };

/** Asks for the PIN, checks it with the server, and remembers it until the browser tab is closed. */
export function PinGate({ role, title, onLogin, children }: Props) {
  const key = `pin-${role}`;
  const [pin, setPin] = useState<string | null>(() => sessionStorage.getItem(key));
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  const logout = () => {
    sessionStorage.removeItem(key);
    setPin(null);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    onLogin?.();
    setChecking(true);
    setError("");
    try {
      await api(checkPath[role], { pin: typed.trim() });
      sessionStorage.setItem(key, typed.trim());
      setPin(typed.trim());
      setTyped("");
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? "That PIN is not right. Please try again." : (err as Error).message);
    } finally {
      setChecking(false);
    }
  }

  if (pin) return <>{children(pin, logout)}</>;

  return (
    <div className="notice-page">
      <form className="notice-card" onSubmit={submit}>
        <div className="notice-logo">S</div>
        <h1>{title}</h1>
        <p>
          {restaurant.name} staff only. Enter the {role} PIN.
        </p>
        <div className="pin-form">
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            aria-label={`${role} PIN`}
          />
          {error && <p className="error-text">{error}</p>}
          <button className="btn-primary" disabled={!typed.trim() || checking}>
            {checking ? "Checking…" : "Open"}
          </button>
        </div>
      </form>
      <Footer />
    </div>
  );
}

/** Wraps an API call so that a wrong or changed PIN sends the user back to the PIN screen. */
export async function staffApi<T>(pin: string, logout: () => void, path: string, options: { method?: string; body?: unknown } = {}) {
  try {
    return await api<T>(path, { ...options, pin });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) logout();
    throw err;
  }
}
