import { useEffect, useState } from "react";
import { getApps, initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
  connectAuthEmulator,
  browserSessionPersistence,
  setPersistence,
} from "firebase/auth";
import { CalendarDays, CheckCircle2, LogOut } from "lucide-react";
import type { Send } from "./Lounge";
import { Snapshot, Reservation, slotLabel } from "@/lounge";

const emulator = process.env.NEXT_PUBLIC_AUTH_EMULATOR;
const app =
  getApps()[0] ||
  initializeApp({
    projectId: emulator ? "demo-lounge" : "hukka-bukka-lounge-9b47",
    authDomain: "hukka-bukka-lounge-9b47.firebaseapp.com",
    apiKey: emulator ? "fake-key" : "AIzaSyA_Pa4r-gtPjPQ8PGPsYTH7bGyO3j27tgQ",
    appId: "1:555034989936:web:e7eed5f4864a031788ebb5",
  });
const auth = getAuth(app);
if (emulator && !auth.emulatorConfig)
  connectAuthEmulator(auth, emulator, { disableWarnings: true });
const persistence = setPersistence(auth, browserSessionPersistence);
const day = (start: number) =>
  new Date(start).toLocaleDateString("en-IN", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "Asia/Kolkata",
  });

export default function Reserve({
  data,
  send,
}: {
  data: Snapshot;
  send: Send;
}) {
  const [user, set] = useState<User | null>(null);
  const [mine, show] = useState<Reservation | null>();
  const [error, message] = useState("");
  const [loading, busy] = useState(false);
  const [date, pick] = useState("");
  const [start, time] = useState(0);
  const [party, size] = useState(2);
  const slots = data.slots || [];
  const days = Array.from(new Set(slots.map((s) => day(s.start))));
  const selected = days.includes(date) ? date : days[0];
  async function run(action: string, who: User) {
    busy(true);
    message("");
    try {
      const googleToken = await who.getIdToken();
      const result = await send(action, {
        googleToken,
        party,
        start,
        id: mine?.id,
      });
      if (result && auth.currentUser?.uid === who.uid) show(result.mine);
    } catch {
      message("Please sign in again to manage your booking.");
    } finally {
      busy(false);
    }
  }
  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        set(u);
        show(undefined);
      }),
    [],
  );
  useEffect(() => {
    if (!user) return;
    let active = true;
    const refresh = async () => {
      try {
        const token = await user.getIdToken();
        if (!active) return;
        const result = await send("myBooking", { googleToken: token });
        if (active && result) show(result.mine);
      } catch {
        if (active)
          message(
            "Unable to verify your Google account. Please sign in again.",
          );
      }
    };
    refresh();
    return () => {
      active = false;
    };
  }, [user, send]);
  return (
    <div className="stack">
      <h3>{mine ? "Your reservation" : "Reserve a slot"}</h3>
      {user && (
        <div className="spread">
          <small>{user.email}</small>
          <button className="back" onClick={() => signOut(auth)}>
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      )}
      {mine ? (
        <div className="stack">
          <div className="row free">
            <CheckCircle2 size={19} />
            Confirmed · #{mine.id.slice(0, 8).toUpperCase()}
          </div>
          <b>
            {slotLabel(mine.start)} IST · {mine.party} guests
          </b>
          <p>
            Show this reference to your waiter. We hold your slot for 15 minutes
            after the start time.
          </p>
          <button
            className="btn"
            disabled={loading}
            onClick={() => {
              if (user && confirm("Cancel this reservation?"))
                run("cancelBooking", user);
            }}
          >
            Cancel reservation
          </button>
          <button
            className="back"
            disabled={loading}
            onClick={() => user && run("myBooking", user)}
          >
            Refresh status
          </button>
        </div>
      ) : (
        <>
          <div className="row bookingSelect">
            <label>
              Date
              <select
                value={selected || ""}
                onChange={(e) => {
                  pick(e.target.value);
                  time(0);
                }}
              >
                {days.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
            <label>
              Guests
              <select
                value={party}
                onChange={(e) => size(Number(e.target.value))}
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          </div>
          <div>
            <p>Arrival time · IST</p>
            <div className="tabs slots">
              {slots
                .filter((s) => day(s.start) === selected)
                .map((s) => (
                  <button
                    key={s.start}
                    className={start === s.start ? "on" : ""}
                    disabled={!s.available}
                    onClick={() => time(s.start)}
                  >
                    {new Date(s.start).toLocaleTimeString("en-IN", {
                      hour: "numeric",
                      minute: "2-digit",
                      timeZone: "Asia/Kolkata",
                      hour12: true,
                    })}
                    {!s.available ? " · Full" : ""}
                  </button>
                ))}
            </div>
          </div>
          <small>
            One active reservation per Google account. Arrive within 15 minutes.
            Ordering opens only after you’re seated.
          </small>
          {!user ? (
            <button
              className="btn gold"
              disabled={loading}
              onClick={async () => {
                busy(true);
                message("");
                try {
                  await persistence;
                  await signInWithPopup(auth, new GoogleAuthProvider());
                } catch (e) {
                  message(
                    "Google sign-in did not finish. Allow pop-ups and try again.",
                  );
                } finally {
                  busy(false);
                }
              }}
            >
              Continue with Google
            </button>
          ) : mine === undefined ? (
            <button className="btn" onClick={() => run("myBooking", user)}>
              Check my reservations
            </button>
          ) : (
            <button
              className="btn gold"
              disabled={
                loading || !slots.some((s) => s.start === start && s.available)
              }
              onClick={() => run("reserve", user)}
            >
              <CalendarDays size={17} />
              Confirm reservation
            </button>
          )}
        </>
      )}
      {error && (
        <p className="amber" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
