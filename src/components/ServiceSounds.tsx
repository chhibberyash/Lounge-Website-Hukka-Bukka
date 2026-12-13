import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, Play } from "lucide-react";
import type { Snapshot } from "@/lounge";
import "./sounds.css";

const melodies = {
  order: [523, 784],
  call: [880, 659, 880],
  billing: [440, 554, 659],
  paid: [523, 659, 784, 1047],
  reservation: [659, 988],
  accepted: [784, 1047],
};
type Cue = keyof typeof melodies;

// Compare stable IDs, so repeated refreshes and already-open tickets stay quiet.
export function cueFor(prev: Snapshot, next: Snapshot): Cue | undefined {
  if (!prev.now || prev.role !== next.role) return;
  if (next.history[0] && !prev.history.some((h) => h.id === next.history[0].id))
    return "paid";
  if (next.role === "Waiter") {
    const old = [...(prev.requests || []), ...prev.visits];
    const incoming = [...(next.requests || []), ...next.visits];
    if (
      incoming.some(
        (v) => v.called && !old.some((x) => x.called && x.id === v.id),
      )
    )
      return "call";
    const seen = new Set(old.flatMap((v) => v.orders.map((o) => o.id)));
    if (
      incoming.some((v) =>
        v.orders.some((o) => o.source === "Guest" && !seen.has(o.id)),
      )
    )
      return "order";
  }
  if (
    next.role !== "Waiter" &&
    next.visits.some(
      (v) => v.billed && !prev.visits.some((x) => x.id === v.id && x.billed),
    )
  )
    return "billing";
  if (
    next.role &&
    next.reservations?.some(
      (r) => !prev.reservations?.some((x) => x.id === r.id),
    )
  )
    return "reservation";
  if (!next.role) {
    if (
      next.visits[0]?.orders.some(
        (o) => !prev.visits[0]?.orders.some((x) => x.id === o.id),
      )
    )
      return "order";
    if (prev.visits[0]?.pending && next.visits[0] && !next.visits[0].pending)
      return "accepted";
  }
}

export function ServiceSounds({
  data,
  staff,
}: {
  data: Snapshot;
  staff: boolean;
}) {
  const key = staff ? "hb.staffSounds" : "hb.guestSounds";
  const context = useRef<AudioContext>();
  const [enabled, enable] = useState(false);
  const [ready, setReady] = useState(false);
  const [unavailable, fail] = useState(false);
  const last = useRef(data);
  const activate = useCallback(async () => {
    try {
      const ctx = (context.current ??= new AudioContext());
      if (ctx.state !== "running") await ctx.resume();
      setReady(ctx.state === "running");
      return ctx;
    } catch {
      fail(true);
    }
  }, []);
  function play(cue: Cue, ctx = context.current) {
    if (!ctx || ctx.state !== "running") return;
    const start = ctx.currentTime + 0.015;
    melodies[cue].forEach((frequency, index) => {
      const time = start + index * 0.145;
      const note = ctx.createOscillator();
      const gain = ctx.createGain();
      note.type = "sine";
      note.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(0.105, time + 0.013);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.49);
      note.connect(gain).connect(ctx.destination);
      note.start(time);
      note.stop(time + 0.5);
    });
  }
  useEffect(() => {
    const saved = localStorage.getItem(key);
    enable(saved === null ? staff : saved === "on");
    return () => {
      context.current?.close();
      context.current = undefined;
    };
  }, [key, staff]);
  useEffect(() => {
    if (!enabled || unavailable) return;
    const unlock = () => {
      if (context.current?.state !== "running") void activate();
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [activate, enabled, unavailable]);
  useEffect(() => {
    const cue = cueFor(last.current, data);
    last.current = data;
    if (enabled && cue) play(cue);
  }, [data, enabled]);
  async function toggle() {
    const turnOn = !enabled || !ready;
    enable(turnOn);
    localStorage.setItem(key, turnOn ? "on" : "off");
    if (turnOn) play("order", await activate());
  }
  if (staff && !data.role) return null;
  return (
    <div className="soundControls guestSounds">
      {unavailable ? (
        <small>Audio unavailable</small>
      ) : (
        <>
          <button
            type="button"
            className="soundButton"
            onClick={toggle}
            aria-pressed={enabled && ready}
          >
            {enabled && ready ? <Volume2 size={16} /> : <VolumeX size={16} />}
            {enabled && ready ? "Sound on" : "Enable sound"}
          </button>
          {staff && enabled && ready && (
            <button
              type="button"
              className="soundButton"
              aria-label="Test sound"
              title="Test sound"
              onClick={async () => play("call", await activate())}
            >
              <Play size={14} />
            </button>
          )}
        </>
      )}
    </div>
  );
}
