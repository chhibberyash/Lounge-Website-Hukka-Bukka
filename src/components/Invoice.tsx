import { CheckCircle2, Clock3, Printer } from "lucide-react";
import { Line, Visit, label, total, money } from "@/lounge";
import { Monogram } from "./Welcome";
import "./invoice.css";

const formatDate = (time: number) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(time);
export const invoiceNumber = (v: Visit) =>
  v.invoice?.number ?? "HB-" + v.id.slice(0, 8).toUpperCase();

export default function Invoice({ v }: { v: Visit }) {
  const lines: Line[] = [];
  for (const order of v.orders)
    for (const item of order.lines) {
      const line = lines.find(
        (l) => l.name === item.name && l.price === item.price,
      );
      if (line) line.qty += item.qty;
      else lines.push({ ...item });
    }
  const contact = v.invoice?.contact;
  const issued = v.invoice?.issued ?? v.paid ?? v.orders.at(-1)?.time;
  const count = lines.reduce((n, l) => n + l.qty, 0);
  return (
    <section className="billShell">
      <article
        className="invoice"
        aria-label={v.paid ? "Paid receipt" : "Invoice"}
      >
        <div className="invoiceBrand">
          <Monogram />
          <div>
            <div className="invoiceName">
              Hukka <em>Bukka</em>
            </div>
            <div className="invoiceLabel">Restaurant & Lounge</div>
          </div>
        </div>
        {contact?.address && (
          <div className="billAddress">{contact.address}</div>
        )}
        <div className="invoiceHeading">
          <div>
            <span className="invoiceLabel">
              {v.paid ? "Receipt" : "Invoice"}
            </span>
            <strong>{invoiceNumber(v)}</strong>
          </div>
          <span className={"billBadge" + (v.paid ? " settled" : "")}>
            {v.paid ? <CheckCircle2 size={15} /> : <Clock3 size={15} />}
            {v.paid ? "Paid" : "Payment due"}
          </span>
        </div>
        <div className="invoiceDetails">
          <span>Table {label(v.number)}</span>
          {issued && (
            <time dateTime={new Date(issued).toISOString()}>
              {formatDate(issued)} IST
            </time>
          )}
        </div>
        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Qty</th>
              <th>Rate</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i}>
                <td>{l.name}</td>
                <td>{l.qty}</td>
                <td>{money(l.price)}</td>
                <td>{money(l.qty * l.price)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="billEnd">
          <div className="billTotal">
            <div>
              <strong>{v.paid ? "Total paid" : "Total due"}</strong>
              <small>
                {count} {count === 1 ? "item" : "items"} · INR
              </small>
            </div>
            <strong>{money(total(v))}</strong>
          </div>
          {v.paid && (
            <div className="billRecorded">
              Payment recorded {formatDate(v.paid)} IST{v.by && " · " + v.by}
            </div>
          )}
          <footer>
            <div className="billDiamond" aria-hidden="true">
              ◆
            </div>
            <div className="billThanks">Thank you for dining with us</div>
            {(contact?.phone || contact?.email) && (
              <div>
                {[contact.phone, contact.email].filter(Boolean).join(" · ")}
              </div>
            )}
            {contact?.instagram && <div>@{contact.instagram}</div>}
          </footer>
        </div>
      </article>
      <button
        className="btn invoicePrint"
        onClick={(e) => {
          const paper = e.currentTarget.previousElementSibling!;
          paper.classList.add("printing");
          const remove = () => paper.classList.remove("printing");
          window.addEventListener("afterprint", remove, { once: true });
          try {
            window.print();
          } catch {
            remove();
          }
        }}
      >
        <Printer size={17} /> Print / Save PDF
      </button>
    </section>
  );
}
