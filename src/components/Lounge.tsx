"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BellRing,
  Check,
  ChevronLeft,
  CalendarDays,
  Images,
  LogOut,
  Phone,
  Sofa,
  Utensils,
  X,
} from "lucide-react";
import Invoice, { invoiceNumber } from "./Invoice";
import { ServiceSounds } from "./ServiceSounds";
import { Codes } from "./Management";
import { Snapshot, Visit, label, total, money, Role } from "@/lounge";
import { ContactEditor } from "./Contact";
import {
  Header,
  Welcome,
  About,
  GuestView,
  Intent,
  ShowView,
} from "./Welcome";
import { Booking, Bookings, Support } from "./Booking";
import { Catalog, Editor } from "./MenuTools";
import { Gallery, GuestGallery } from "./Gallery";
import { ImageOptimizer } from "./ImageOptimizer";
import "./lounge.css";

export type Send = (
  action: string,
  data?: object,
) => Promise<Snapshot | undefined>;
const initial: Snapshot = {
  menu: [],
  gallery: [],
  busy: [],
  tables: [],
  visits: [],
  history: [],
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export default function Lounge({
  page,
  entry,
}: {
  page: string;
  entry?: GuestView;
}) {
  const staff = page === "Biller" || page === "Waiter";
  const attempt: Role = page === "Biller" ? "Biller" : "Waiter";
  const sessionKey = "hb." + attempt;
  const [data, setData] = useState(initial);
  const [error, alert] = useState("");
  const [offline, setOffline] = useState(false);
  const [working, setWorking] = useState(false);
  const pending = useRef(false);
  const seq = useRef(0);
  const [notice, notify] = useState("");
  const [selected, select] = useState("");
  const [tab, change] = useState(page === "Biller" ? "Billing" : "Tables");
  const [panel, setPanel] = useState<{
    view: GuestView;
    category?: string;
    intent?: Intent;
  }>();
  const dialog = useRef<HTMLDialogElement>(null);
  const show: ShowView = (view, category, intent) =>
    setPanel((previous) => ({
      view,
      category: category ?? previous?.category,
      intent,
    }));
  const entered = useRef(false);
  const entrySearch = useRef("");
  const fast = useRef(false);
  // Direct links (QR codes, old URLs) open the matching sheet, then the URL is reset to "/".
  useEffect(() => {
    if (staff || entered.current) return;
    const legacy: Record<string, GuestView> = {
      "#dining": "Menu",
      "#lounge": "Our Lounge",
    };
    const view = entry ?? legacy[location.hash];
    if (!view) return;
    entered.current = true;
    const query = new URLSearchParams(location.search);
    entrySearch.current = location.search;
    const intent: Intent | undefined = query.has("scan")
      ? "scan"
      : query.has("reserve")
        ? "reserve"
        : query.has("table")
          ? "oldcode"
          : undefined;
    // keep a table-QR hash until it has been read below
    history.replaceState(
      history.state,
      "",
      "/" + (location.hash.startsWith("#id=") ? location.hash : ""),
    );
    setPanel({ view, category: query.get("category") ?? undefined, intent });
  }, [staff, entry]);
  useEffect(() => {
    if (panel && !dialog.current?.open) dialog.current?.showModal();
  }, [panel]);
  function dismissPanel() {
    const sheet = dialog.current;
    if (!sheet) return;
    if (
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !sheet.animate
    ) {
      sheet.close();
      return;
    }
    sheet.animate(
      [
        { opacity: 1, transform: "none" },
        { opacity: 0, transform: "translateY(14px) scale(.99)" },
      ],
      { duration: 180, easing: "ease-in", fill: "forwards" },
    ).onfinish = () => sheet.close();
  }
  const [ordering, order] = useState(false);

  const [paid, receipt] = useState<Visit>();
  const activeVisit = useRef<string>();
  const awaiting = useRef(false);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);
  const send: Send = useCallback(
    async (action, body = {}) => {
      if (pending.current) return;
      if (action) {
        pending.current = true;
        setWorking(true);
        alert("");
        notify("");
      }
      const version = ++seq.current;
      try {
        const token = staff ? sessionStorage.getItem(sessionKey) : "";
        const r = await fetch("/api/lounge", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: token ? "Bearer " + token : "",
          },
          body: JSON.stringify({
            action,
            ...(!staff && (!action || action === "withdraw")
              ? { tableId: sessionStorage.getItem("hb.table") }
              : {}),
            ...body,
          }),
        });
        const d = await r.json();
        if (version !== seq.current) return;
        setOffline(false);
        if (!r.ok) {
          alert(d.error || "Please try again.");
          return;
        }
        if (d.token) sessionStorage.setItem(sessionKey, d.token);
        if (staff && !d.role) sessionStorage.removeItem(sessionKey);
        if (!staff) {
          const latest = d.history[0];
          const current = d.visits[0];
          if (current?.draft) sessionStorage.setItem("hb.table", current.id);
          else if (current || !action) sessionStorage.removeItem("hb.table");
          const newReceipt =
            latest && sessionStorage.getItem("seenBill") !== latest.id;
          if (
            awaiting.current &&
            !current &&
            !newReceipt &&
            action !== "withdraw"
          )
            alert("Your request was closed. Please check with your waiter.");
          awaiting.current = !!current?.pending;

          if (d.visits.length) {
            activeVisit.current = d.visits[0].id;
            receipt(undefined);
            if (latest) sessionStorage.setItem("seenBill", latest.id);
          } else if (
            newReceipt &&
            (!entrySearch.current || latest.id === activeVisit.current)
          )
            receipt(latest);
        }
        // Keep menu and gallery objects identical between polls when nothing changed,
        // so photos are never re-rendered or refetched by background refreshes.
        setData((prev) => ({
          ...d,
          menu: same(prev.menu, d.menu) ? prev.menu : d.menu,
          gallery: same(prev.gallery, d.gallery) ? prev.gallery : d.gallery,
        }));
        return d;
      } catch {
        if (version === seq.current) setOffline(true);
      } finally {
        if (action) {
          pending.current = false;
          setWorking(false);
        }
      }
    },
    [staff, sessionKey],
  );
  useEffect(() => {
    const scan = () => {
      const id = new URLSearchParams(location.hash.slice(1))
        .get("id")
        ?.toUpperCase();
      if (entry === "Book" && id) {
        history.replaceState(history.state, "", "/");
        send("join", { tableId: id });
      } else send("");
    };
    scan();
    window.addEventListener("hashchange", scan);
    let tick = 0;
    const timer = setInterval(() => {
      if (!fast.current && ++tick % 5) return;
      if ((staff && sessionStorage.getItem(sessionKey)) || !document.hidden)
        send("");
    }, 3000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("hashchange", scan);
    };
  }, [send, page, entry, staff, sessionKey]);
  const v = staff ? data.visits.find((x) => x.id === selected) : data.visits[0];
  fast.current =
    staff || panel?.view === "Book" || !!data.visits[0]?.pending;
  function toTop() {
    window.scrollTo(0, 0);
    dialog.current
      ?.querySelectorAll(".guestPane")
      .forEach((pane) => (pane.scrollTop = 0));
  }
  function reset() {
    select("");
    order(false);
    alert("");
    notify("");
    toTop();
  }
  function open(id: string, take = false) {
    reset();
    select(id);
    order(take);
  }
  const login = (
    <form
      className="panel stack narrow"
      onSubmit={async (e) => {
        e.preventDefault();
        const d = await send("login", {
          role: attempt,
          pin: new FormData(e.currentTarget).get("pin"),
        });
        if (d) change(attempt === "Biller" ? "Billing" : "Tables");
      }}
    >
      <div className="kicker">Private access</div>
      <h2>{attempt === "Waiter" ? "Waiter" : "Billing"} sign in</h2>
      <label>
        {attempt} PIN
        <input
          required
          name="pin"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
        />
      </label>
      <button className="btn gold">
        Sign in as {attempt} <ArrowRight size={18} />
      </button>
    </form>
  );

  const menu = (
    <Catalog
      key={v?.id}
      data={data}
      visit={v}
      send={send}
      book={() => order(false)}
      done={() => {
        order(false);
        notify("Order placed");
        toTop();
      }}
    />
  );
  const service = v && (
    <>
      <div className="spread">
        <h2>Table {label(v.number)}</h2>
        {!data.role && !v.pending && (
          <button
            className="btn"
            disabled={v.called}
            onClick={() => send("call", { id: v.id })}
          >
            <BellRing size={17} />
            {v.called ? "Waiter called" : "Call waiter"}
          </button>
        )}
        {data.role === "Waiter" && v.called && (
          <button
            className="btn gold"
            onClick={() => send("attend", { id: v.id })}
          >
            <BellRing size={17} />
            Mark attended
          </button>
        )}
      </div>
      {v.draft ? (
        <>
          <button
            className="back"
            onClick={() => {
              sessionStorage.removeItem("hb.table");
              send("");
            }}
          >
            <ChevronLeft size={16} />
            Change table
          </button>
          {menu}
        </>
      ) : v.pending ? (
        <>
          <div className="row">
            <span className="amber">
              {v.called ? "Waiter called" : "Order sent to your waiter"}
            </span>
            <button
              className="back"
              onClick={() => send("withdraw", { id: v.id })}
            >
              Cancel request
            </button>
          </div>
          {v.orders.length > 0 && <Ticket v={v} />}
        </>
      ) : ordering && !v.billed ? (
        <>
          <button className="back" onClick={() => order(false)}>
            <ChevronLeft />
            Back to table
          </button>
          {menu}
        </>
      ) : (
        <>
          {!v.billed && data.role !== "Biller" && (
            <div className="row">
              <button
                className="btn gold"
                onClick={() => {
                  order(true);
                  notify("");
                }}
              >
                {data.role ? "Take order" : "Order from menu"}
                <ArrowRight size={17} />
              </button>
              {data.role === "Waiter" && !v.orders.length && (
                <button
                  className="btn"
                  onClick={async () => {
                    if (await send("release", { id: v.id })) reset();
                  }}
                >
                  Release table
                </button>
              )}
            </div>
          )}
          {v.orders.length ? (
            <Ticket
              v={v}
              role={data.role}
              send={send}
              paid={() => {
                reset();
                change("History");
                notify(
                  "Payment recorded · Table " + label(v.number) + " is free",
                );
              }}
            />
          ) : (
            <p>No orders yet.</p>
          )}
        </>
      )}
    </>
  );
  const role = data.role;
  const tabs =
    role === "Biller"
      ? [
          "Billing",
          "Tables",
          "Menu",
          "Gallery",
          "Table QR",
          "Reservations",
          "History",
          "Settings",
        ]
      : ["Tables", "Calls", "Billing", "Reservations", "History"];
  const list =
    tab === "History"
      ? data.history
      : tab === "Calls"
        ? data.visits.filter((x) => x.called)
        : data.visits.filter((x) => x.billed);
  const toast = (error || offline || notice) && (
    <button
      className="toast"
      role="status"
      onClick={() => {
        alert("");
        notify("");
      }}
    >
      {offline ? "Connection lost · Reconnecting…" : error || notice}
      <X size={16} />
    </button>
  );
  const views = [
    ["Menu", "Menu", "Menu", Utensils],
    ["Our Lounge", "Our Lounge", "Lounge", Sofa],
    ["Gallery", "Gallery", "Gallery", Images],
    ["Contact", "Contact", "Contact", Phone],
    [
      "Book",
      v ? "Table " + label(v.number) : "Book a Table",
      v ? "Table " + label(v.number) : "Book",
      CalendarDays,
    ],
  ] as const;
  const tabs2 = (dock: boolean) => (
    <nav
      className={dock ? "guestDock" : "guestTabs"}
      aria-label={dock ? "Sections" : "Explore"}
    >
      {views.map(([view, full, short, Icon]) => (
        <button
          key={view}
          aria-pressed={panel?.view === view}
          onClick={() => show(view)}
        >
          {dock && <Icon size={20} />}
          {dock ? short : full}
        </button>
      ))}
    </nav>
  );
  const bookFlow = v ? (
    service
  ) : paid ? (
    <div className="stack">
      <h2>Payment received</h2>
      <Ticket v={paid} />
      <button
        className="btn"
        onClick={() => {
          sessionStorage.setItem("seenBill", paid.id);
          receipt(undefined);
        }}
      >
        Done
      </button>
    </div>
  ) : (
    <Booking
      key={panel?.intent ?? "none"}
      intent={panel?.intent}
      data={data}
      send={send}
    />
  );
  return (
    <div className={"hb " + (!staff ? "home" : "inside")}>
      <Header show={show} page={page} table={!staff ? v?.number : undefined} />
      {!panel && toast}
      {panel && (
        <dialog
          className="guestSheet"
          ref={dialog}
          aria-label="Explore Hukka Bukka"
          onCancel={(e) => {
            e.preventDefault();
            dismissPanel();
          }}
          onClose={() => setPanel(undefined)}
        >
          <div className="guestBar">
            <b className="guestTitle">
              {panel.view === "Book"
                ? v
                  ? "Table " + label(v.number)
                  : "Book a Table"
                : panel.view}
            </b>
            {tabs2(false)}
            <button
              className="roundClose"
              aria-label="Close view"
              onClick={dismissPanel}
            >
              <X size={21} />
            </button>
          </div>
          <div className="guestPane" hidden={panel.view !== "Menu"}>
            <fieldset className="wrap stack" disabled={working}>
              {v?.pending ? (
                service
              ) : (
                <Catalog
                  key={v?.id}
                  initialCategory={panel.category}
                  data={data}
                  visit={v}
                  send={send}
                  book={() => show("Book")}
                  done={() => {
                    notify("Order placed");
                    const pane = dialog.current?.querySelector(".guestPane");
                    if (pane) pane.scrollTop = 0;
                  }}
                />
              )}
            </fieldset>
          </div>
          <div className="guestPane" hidden={panel.view !== "Our Lounge"}>
            <About show={show} contact={data.contact} />
          </div>
          {panel.view === "Gallery" && (
            <div className="guestPane fill">
              <GuestGallery photos={data.gallery} />
            </div>
          )}
          {panel.view === "Contact" && (
            <div className="guestPane">
              <About show={show} hours contact={data.contact} />
            </div>
          )}
          {panel.view === "Book" && (
            <div className="guestPane">
              <fieldset className="wrap stack" disabled={working}>
                <ServiceSounds data={data} staff={false} />
                {bookFlow}
              </fieldset>
            </div>
          )}
          {tabs2(true)}
          {toast}
        </dialog>
      )}
      {!staff ? (
        <Welcome show={show} covered={!!panel} />
      ) : (
        <main className="wrap stack">
          {staff && <ServiceSounds data={data} staff />}
          <fieldset disabled={working} className="stack">
            {staff ? (
              !role ? (
                login
              ) : (
                <>
                  <div className="spread">
                    <div className="kicker live">{role} · Service desk</div>
                    <button
                      className="back"
                      onClick={async () => {
                        if (await send("logout")) {
                          reset();
                          change("Tables");
                        }
                      }}
                    >
                      <LogOut size={16} />
                      Sign out
                    </button>
                  </div>
                  <div className="tabs">
                    {tabs.map((t) => (
                      <button
                        className={tab === t ? "on" : ""}
                        key={t}
                        onClick={() => {
                          reset();
                          change(t);
                        }}
                      >
                        {t}
                        {["Calls", "Billing"].includes(t) &&
                          " · " +
                            data.visits.filter((x) =>
                              t === "Calls" ? x.called : x.billed,
                            ).length}
                      </button>
                    ))}
                  </div>
                  {role === "Waiter" && !!data.requests?.length && (
                    <section className="stack">
                      <div className="kicker">
                        Incoming · {data.requests.length}
                      </div>
                      {data.requests.map((req) => (
                        <div className="panel stack" key={req.id}>
                          <div className="spread">
                            <b>
                              Table {label(req.number)} ·{" "}
                              {req.called ? "Waiter call" : "Guest order"}
                            </b>
                            <small>
                              {req.orders[0] &&
                                new Date(
                                  req.orders[0].time,
                                ).toLocaleTimeString()}
                            </small>
                          </div>
                          {req.orders.map((o) => (
                            <div key={o.id}>
                              {o.lines.map((line, index) => (
                                <div key={index} className="spread">
                                  <span>
                                    {line.qty} × {line.name}
                                  </span>
                                  {money(line.qty * line.price)}
                                </div>
                              ))}
                            </div>
                          ))}
                          <div className="row">
                            <button
                              className="btn gold"
                              onClick={async () => {
                                const result = await send("accept", {
                                  id: req.id,
                                });
                                const visit = result?.visits.find(
                                  (x) => x.number === req.number,
                                );
                                if (visit) open(visit.id);
                              }}
                            >
                              {req.called ? "Accept call" : "Accept order"}
                            </button>
                            <button
                              className="btn"
                              onClick={() => send("decline", { id: req.id })}
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      ))}
                    </section>
                  )}
                  {v ? (
                    <>
                      <button className="back" onClick={reset}>
                        <ChevronLeft size={17} />
                        Back to {tab.toLowerCase()}
                      </button>
                      {service}
                    </>
                  ) : tab === "Reservations" ? (
                    <Bookings data={data} send={send} open={open} />
                  ) : tab === "Settings" ? (
                    <div className="settingsGrid">
                      <ContactEditor details={data.contact} send={send} />
                      <Support data={data} send={send} />
                      <ImageOptimizer data={data} send={send} />
                    </div>
                  ) : tab === "Gallery" ? (
                    <Gallery photos={data.gallery} send={send} />
                  ) : tab === "Menu" ? (
                    <Editor menu={data.menu} send={send} />
                  ) : tab === "Table QR" ? (
                    <Codes data={data} send={send} />
                  ) : tab === "Tables" ? (
                    <>
                      <div className="spread">
                        <h2>Table overview</h2>
                        <p>
                          {data.tables.length - data.busy.length} free ·{" "}
                          {data.busy.length} busy
                        </p>
                      </div>
                      <div className="floor">
                        {data.tables.map((n) => {
                          const x = data.visits.find((t) => t.number === n);
                          return (
                            <button
                              key={n}
                              disabled={!x && role !== "Waiter"}
                              className={
                                "panel stack " + (x?.called ? "calling" : "")
                              }
                              onClick={async () => {
                                if (x) open(x.id);
                                else if (
                                  confirm("Seat guests at table " + n + "?")
                                ) {
                                  const result = await send("seat", {
                                    number: n,
                                  });
                                  const seated = result?.visits.find(
                                    (t) => t.number === n,
                                  );
                                  if (seated) open(seated.id);
                                }
                              }}
                            >
                              <div className="spread">
                                <b>Table {label(n)}</b>
                                <span className={x ? "amber" : "free"}>
                                  {x?.called
                                    ? "Calling"
                                    : x?.billed
                                      ? "Billing"
                                      : x
                                        ? "Busy"
                                        : "Free"}
                                </span>
                              </div>
                              <small>
                                {x
                                  ? x.orders.filter((o) => !o.served).length +
                                    " pending · " +
                                    money(total(x))
                                  : role === "Waiter"
                                    ? "+ Seat guests"
                                    : "Available"}
                              </small>
                              {x?.orders.some(
                                (o) => !o.served && o.source === "Guest",
                              ) && <span className="amber">Guest order</span>}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <>
                      <h2>
                        {tab === "History"
                          ? "Recent payments"
                          : tab === "Calls"
                            ? "Waiter calls"
                            : "Ready for billing"}
                      </h2>
                      {!list.length && (
                        <p>
                          {tab === "History"
                            ? "No payments recorded."
                            : tab === "Calls"
                              ? "No pending calls."
                              : "No bills awaiting payment."}
                        </p>
                      )}
                      {list.map((x) =>
                        x.paid ? (
                          <details className="panel" key={x.id}>
                            <summary>
                              {invoiceNumber(x)} · Table {label(x.number)} ·{" "}
                              {money(total(x))} ·{" "}
                              {new Date(x.paid).toLocaleString()} · {x.by}
                            </summary>
                            <Ticket v={x} />
                          </details>
                        ) : (
                          <button
                            className="panel spread"
                            key={x.id}
                            onClick={() => open(x.id)}
                          >
                            <b>Table {label(x.number)}</b>
                            {x.called ? "Waiter called · " : ""}
                            {money(total(x))}
                            <ArrowRight size={18} />
                          </button>
                        ),
                      )}
                    </>
                  )}
                </>
              )
            ) : null}
          </fieldset>
        </main>
      )}
    </div>
  );
}

function Ticket({
  v,
  role,
  send,
  paid,
}: {
  v: Visit;
  role?: Role;
  send?: Send;
  paid?: () => void;
}) {
  if (v.billed)
    return (
      <div className="stack">
        <Invoice v={v} />{" "}
        {role && !v.paid && (
          <button
            className="btn gold billPay"
            onClick={async () => {
              if (
                confirm(
                  "Confirm receipt of " +
                    money(total(v)) +
                    " for table " +
                    v.number +
                    "?",
                ) &&
                (await send?.("pay", { id: v.id }))
              )
                paid?.();
            }}
          >
            Mark as paid
          </button>
        )}
      </div>
    );
  return (
    <article className="panel stack ticket">
      <h3>Orders · Table {label(v.number)}</h3>
      {v.orders.map((o) => (
        <div key={o.id} className="batch">
          <div className="spread">
            <small>
              {o.source} · {new Date(o.time).toLocaleTimeString()}
            </small>
            {role === "Waiter" && !o.served ? (
              <button
                className="btn"
                onClick={() => send?.("serve", { id: v.id, order: o.id })}
              >
                <Check size={16} />
                Mark served
              </button>
            ) : (
              <small>
                {v.pending ? "Sent" : o.served ? "Served" : "In progress"}
              </small>
            )}
          </div>
          {o.lines.map((l, i) => (
            <div className="spread" key={i}>
              <span>
                {l.qty} × {l.name}
              </span>
              {money(l.qty * l.price)}
            </div>
          ))}
        </div>
      ))}
      <div className="spread">
        <b>Total</b>
        <b>{money(total(v))}</b>
      </div>
      {role === "Waiter" && !v.billed && (
        <button
          disabled={!v.orders.every((o) => o.served)}
          className="btn gold"
          onClick={() => send?.("bill", { id: v.id })}
        >
          Send to billing
        </button>
      )}
    </article>
  );
}
