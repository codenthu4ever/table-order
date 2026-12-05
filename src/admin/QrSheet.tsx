import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { restaurant } from "../../saffron.config";

/** The address guests open. Uses the address this admin page is on. */
export const tableLink = (base: string, table: number) => `${base.replace(/\/+$/, "")}/?table=${table}`;

/** A printable page with one QR code per table. The codes are made here in the browser. */
export function QrSheet() {
  const [base, setBase] = useState(window.location.origin);
  const [codes, setCodes] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      Array.from({ length: restaurant.tables }, (_, i) =>
        QRCode.toString(tableLink(base, i + 1), { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#2f1f14", light: "#ffffff" } }),
      ),
    ).then((svgs) => !cancelled && setCodes(svgs));
    return () => {
      cancelled = true;
    };
  }, [base]);

  const isLocal = /localhost|127\.0\.0\.1/.test(base);

  return (
    <>
      <div className="no-print qr-tools">
        <h2 className="section-title">QR codes</h2>
        <p className="hint">One code per table. Print this page and place each code on its table.</p>
        <label className="field">
          <span>Link address</span>
          <input value={base} onChange={(e) => setBase(e.target.value)} />
        </label>
        {isLocal && (
          <p className="warn">
            This is a local address, so these codes only work on this computer. Print the codes from your live Cloudflare address instead.
          </p>
        )}
        <button className="btn-primary" onClick={() => window.print()}>
          Print QR codes
        </button>
      </div>

      <div className="qr-grid">
        {codes.map((svg, i) => (
          <div key={i} className="qr-card">
            <div className="qr-brand">{restaurant.name}</div>
            <div className="qr-table">Table {i + 1}</div>
            <div className="qr-code" dangerouslySetInnerHTML={{ __html: svg }} />
            <div className="qr-help">Scan to see the menu and order</div>
            <div className="qr-link">{tableLink(base, i + 1)}</div>
          </div>
        ))}
      </div>
    </>
  );
}
