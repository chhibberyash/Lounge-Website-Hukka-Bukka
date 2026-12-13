import { useState } from "react";
import {
  Download,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Trash2,
  X,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Snapshot, label } from "@/lounge";
import type { Send } from "./Lounge";

export function Codes({ data, send }: { data: Snapshot; send: Send }) {
  const [editing, edit] = useState<number>();
  const [number, set] = useState("");
  const [qr, show] = useState<number>();
  const [all, showAll] = useState(false);
  const origin = process.env.NEXT_PUBLIC_GUEST_ORIGIN || location.origin;
  const url = (n: number) => origin + "/book-a-table#id=" + data.tableIds?.[n];
  const selected = all ? data.tables : data.tables.filter((n) => n === qr);
  function download(n: number) {
    const code = document
      .getElementById("qr-" + n)!
      .cloneNode(true) as SVGSVGElement;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 250 298");
    svg.setAttribute("width", "250");
    svg.setAttribute("height", "298");
    const bg = document.createElementNS(ns, "rect");
    bg.setAttribute("width", "100%");
    bg.setAttribute("height", "100%");
    bg.setAttribute("fill", "white");
    code.setAttribute("x", "30");
    code.setAttribute("y", "40");
    svg.append(bg, code);
    for (const [y, size, caption] of [
      [30, 17, "Hukka Bukka · Table " + label(n)],
      [244, 13, "SCAN TO ORDER"],
      [274, 14, "Table ID: " + data.tableIds?.[n]],
    ] as const) {
      const text = document.createElementNS(ns, "text");
      text.setAttribute("x", "125");
      text.setAttribute("y", String(y));
      text.setAttribute("text-anchor", "middle");
      text.setAttribute("font-size", String(size));
      text.setAttribute("font-family", "sans-serif");
      text.textContent = caption;
      svg.append(text);
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([new XMLSerializer().serializeToString(svg)], {
        type: "image/svg+xml",
      }),
    );
    a.download = "Hukka-Bukka-Table-" + n + ".svg";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <>
      <div className="spread">
        <h2>Tables & QR codes</h2>
        <button
          className="btn"
          disabled={!data.tables.length}
          onClick={() => {
            showAll(true);
            show(undefined);
          }}
        >
          <QrCode size={18} />
          All codes
        </button>
      </div>
      <form
        className="row panel tableForm"
        onSubmit={async (e) => {
          e.preventDefault();
          const n = Number(number);
          if (
            await send(editing ? "editTable" : "addTable", {
              previous: editing,
              number: n,
            })
          ) {
            edit(undefined);
            set("");
            showAll(false);
            show(n);
          }
        }}
      >
        <label>
          {editing ? "Renumber table " + label(editing) : "Table number"}
          <input
            required
            value={number}
            type="number"
            min={1}
            max={9999}
            placeholder="e.g. 21"
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <button className="btn gold">
          <Plus size={17} />
          {editing ? "Save number" : "Add table"}
        </button>
        {editing && (
          <button
            type="button"
            className="back"
            onClick={() => {
              edit(undefined);
              set("");
            }}
          >
            Cancel
          </button>
        )}
      </form>
      {selected.length > 0 && (
        <>
          <div className="spread">
            <p>Print from your guest site address · {origin}</p>
            <div className="row">
              <button className="btn gold" onClick={() => window.print()}>
                <Printer size={17} />
                Print {all ? "codes" : "code"}
              </button>
              <button
                className="btn"
                aria-label="Close codes"
                onClick={() => {
                  show(undefined);
                  showAll(false);
                }}
              >
                <X size={17} />
              </button>
            </div>
          </div>
          <div className="floor codes">
            {selected.map((n) => (
              <div key={n}>
                <QRCodeSVG
                  id={"qr-" + n}
                  size={190}
                  marginSize={4}
                  level="M"
                  value={url(n)}
                />
                <b>Table {label(n)} · Scan to order</b>
                <small style={{ color: "#352311" }}>
                  Table ID · {data.tableIds?.[n]}
                </small>
                <button className="row" onClick={() => download(n)}>
                  <Download size={16} />
                  Download SVG
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      <p>
        Change or delete free tables here. Print a fresh code after changing a
        number.
      </p>
      <div className="floor">
        {data.tables.map((n) => {
          const busy = data.busy.includes(n);
          return (
            <div className="panel stack" key={n}>
              <div className="spread">
                <b>Table {label(n)}</b>
                <span className={busy ? "amber" : "free"}>
                  {busy ? "Busy" : "Free"}
                </span>
              </div>
              <small>ID · {data.tableIds?.[n]}</small>
              <button
                className="back"
                disabled={busy}
                onClick={async () => {
                  if (
                    confirm(
                      "Replace this ID? The old printed QR will stop working.",
                    ) &&
                    (await send("rotateId", { number: n, previous: n }))
                  ) {
                    showAll(false);
                    show(n);
                    window.scrollTo(0, 0);
                  }
                }}
              >
                Replace table ID
              </button>
              <div className="spread">
                <button
                  className="row amber"
                  onClick={() => {
                    showAll(false);
                    show(n);
                    window.scrollTo(0, 0);
                  }}
                >
                  <QrCode size={18} />
                  Generate QR
                </button>
                <button
                  className="iconBtn"
                  aria-label={"Edit table " + n}
                  disabled={busy}
                  onClick={() => {
                    edit(n);
                    set(String(n));
                    window.scrollTo(0, 0);
                  }}
                >
                  <Pencil size={17} />
                </button>
                <button
                  className="iconBtn"
                  aria-label={"Delete table " + n}
                  disabled={busy}
                  onClick={async () => {
                    if (
                      confirm(
                        "Delete table " +
                          n +
                          "? Its QR code will no longer work.",
                      ) &&
                      (await send("deleteTable", { previous: n }))
                    ) {
                      if (editing === n) {
                        edit(undefined);
                        set("");
                      }
                      if (qr === n) show(undefined);
                    }
                  }}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

export async function compress(file: File, max: number) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 15000000
  )
    throw Error();
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, max / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas
      .getContext("2d")!
      .drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const q of [0.88, 0.76, 0.64, 0.5, 0.35]) {
      const data = canvas.toDataURL("image/jpeg", q);
      if (data.length < 1199000) return data;
    }
    throw Error();
  } finally {
    image.close();
  }
}
