import { useCallback, useState } from "react";
import { ArrowRight, CalendarDays, ScanLine, Clock, Users } from "lucide-react";

import dynamic from "next/dynamic";
import { Snapshot, label, slotLabel } from "@/lounge";
import type { Send } from "./Lounge";
import Scanner from "./Scanner";
import type { Intent } from "./Welcome";
const Reserve = dynamic(() => import("./Reserve"), {
  ssr: false,
  loading: () => <p>Loading reservations…</p>,
});
export function Booking({
  data,
  send,
  intent,
}: {
  data: Snapshot;
  send: Send;
  intent?: Intent;
}) {
  const [advance, choose] = useState(intent === "reserve");
  const [scan, toggle] = useState(intent === "scan");
  const [tableId, set] = useState("");

  const [old, invalid] = useState(intent === "oldcode");
  const found = useCallback(
    (id: string) => {
      toggle(false);
      set(id);
      invalid(false);
      send("join", { tableId: id });
    },
    [send],
  );
  return (
    <section className="bookingLayout">
      <div className="bookingPhoto">
        <div className="kicker ornament">Hukka Bukka</div>
        <h2>{advance ? "Plan your visit" : "At the lounge"}</h2>
        <p>
          {advance
            ? "Reserve a one-hour slot for up to four guests."
            : "Scan the QR on your table or enter the ID printed below it."}
        </p>
      </div>
      <div className="panel stack bookingPanel">
        <div className="tabs bookingTabs">
          <button
            className={!advance ? "on" : ""}
            onClick={() => choose(false)}
          >
            <ScanLine size={17} />
            At my table
          </button>
          <button
            className={advance ? "on" : ""}
            onClick={() => {
              choose(true);
              toggle(false);
            }}
          >
            <CalendarDays size={17} />
            Reserve ahead
          </button>
        </div>
        {advance ? (
          <Reserve data={data} send={send} />
        ) : (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              found(tableId);
            }}
          >
            <h3>Order at your table</h3>
            {old && (
              <p className="amber">Use the table ID printed below the QR.</p>
            )}
            {scan && <Scanner found={found} />}
            <button type="button" className="btn" onClick={() => toggle(!scan)}>
              <ScanLine size={19} />
              {scan ? "Close scanner" : "Scan table QR"}
            </button>
            <label>
              Table ID
              <input
                autoComplete="off"
                placeholder="Scan or enter the 16-character ID"
                value={tableId}
                maxLength={19}
                required
                pattern="[A-F0-9]{16}"
                onChange={(e) => {
                  set(e.target.value.replace(/[\s-]/g, "").toUpperCase());
                }}
              />
            </label>
            <button
              className="btn gold"
              disabled={!/^[A-F0-9]{16}$/.test(tableId)}
            >
              Open menu <ArrowRight size={18} />
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
export function Bookings({
  data,
  send,
  open,
}: {
  data: Snapshot;
  send: Send;
  open: (id: string) => void;
}) {
  const reservations = [...(data.reservations || [])].sort(
    (a, b) => a.start - b.start,
  );
  const free = data.tables.filter((n) => !data.busy.includes(n));
  return (
    <>
      <h2>Reservations</h2>
      <p>
        Check in guests within 15 minutes of their slot start. Unclaimed
        reservations expire after that window.
      </p>
      {!reservations.length && <p>No upcoming reservations.</p>}
      {reservations.map((r) => (
        <div className="panel stack" key={r.id}>
          <div className="spread">
            <b>{r.name}</b>
            <span className="amber">#{r.id.slice(0, 8).toUpperCase()}</span>
          </div>
          <div className="row">
            <Clock size={17} />
            {slotLabel(r.start)} IST <Users size={17} />
            {r.party} guests
          </div>
          <div className="spread">
            {data.role === "Waiter" && (
              <form
                className="row"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const n = Number(new FormData(e.currentTarget).get("number"));
                  const result = await send("seat", {
                    number: n,
                    booking: r.id,
                  });
                  const visit = result?.visits.find((v) => v.number === n);
                  if (visit) open(visit.id);
                }}
              >
                <label>
                  Free table
                  <select name="number" required>
                    {free.map((n) => (
                      <option key={n} value={n}>
                        Table {label(n)}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="btn gold"
                  disabled={!free.length || r.start > (data.now || 0) + 900000}
                >
                  Check in
                </button>
              </form>
            )}
            <button
              className="back"
              onClick={() => {
                if (confirm("Cancel this reservation?"))
                  send("cancelReservation", { id: r.id });
              }}
            >
              Cancel reservation
            </button>
          </div>
        </div>
      ))}
    </>
  );
}
export function Support({ data, send }: { data: Snapshot; send: Send }) {
  const [ok, done] = useState(false);
  return (
    <form
      className="panel narrow stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const values = new FormData(form);
        done(false);
        const result = await send("support", {
          email: String(values.get("email")).trim(),
          role: "Biller",
          pin: values.get("pin"),
        });
        form.querySelector<HTMLInputElement>("[name=pin]")!.value = "";
        if (result) done(true);
      }}
    >
      <div className="kicker">Google sign-in</div>
      <h3>Support email</h3>
      <p>
        This address may appear on the Google consent screen. Use an address
        authorized for the Firebase project.
      </p>
      <label>
        Support email
        <input
          name="email"
          type="email"
          defaultValue={data.supportEmail}
          required
          onChange={() => done(false)}
        />
      </label>
      <label>
        Confirm biller PIN
        <input
          name="pin"
          type="password"
          inputMode="numeric"
          required
          autoComplete="off"
        />
      </label>
      <button className="btn gold">Update support email</button>
      {ok && (
        <p role="status" className="free">
          Firebase accepted the update.
        </p>
      )}
    </form>
  );
}
