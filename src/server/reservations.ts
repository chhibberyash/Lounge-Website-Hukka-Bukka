import { randomUUID, createHash } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import type { Reservation, Slot } from "@/lounge";

export class InputError extends Error {}
export function check(
  ok: unknown,
  message = "Action unavailable. Please refresh.",
): asserts ok {
  if (!ok) throw new InputError(message);
}
export type Booking = Reservation & { account: string };
export type BookingState = {
  reservations: Booking[];
  attempts: { account: string; time: number }[];
  tables: number[];
};
const minute = 60000,
  day = 1440 * minute;
const offset = 330 * minute;
export const active = (r: Booking, now: number) => r.start + 15 * minute > now;
export const visible = ({ id, name, start, party }: Booking): Reservation => ({
  id,
  name,
  start,
  party,
});
export async function google(token: string) {
  try {
    const user = await getAuth().verifyIdToken(token);
    const subject = user.firebase.identities?.["google.com"]?.[0];
    if (
      user.firebase.sign_in_provider === "google.com" &&
      typeof subject === "string" && subject &&
      user.email_verified &&
      user.email
    ) {
      return {
        account: createHash("sha256").update(subject).digest("hex"),
        name: (user.name || user.email.split("@")[0]).slice(0, 64),
      };
    }
  } catch {}
  throw new InputError(
    "Please sign in with Google to manage your reservation.",
  );
}
export function slots(state: BookingState, now: number): Slot[] {
  const midnight = Math.floor((now + offset) / day) * day - offset;
  const capacity = Math.floor(state.tables.length / 2);
  const counts = new Map<number, number>();
  for (const r of state.reservations)
    counts.set(r.start, (counts.get(r.start) || 0) + 1);
  const list: Slot[] = [];
  for (let d = 0; d < 14; d++) {
    const date = midnight + d * day;
    if (new Date(date + offset).getUTCDay() === 1) continue;
    for (let h = 16; h < 20; h++) {
      const start = date + h * 60 * minute;
      if (start >= now + 30 * minute)
        list.push({ start, available: (counts.get(start) || 0) < capacity });
    }
  }
  return list;
}
export function reserve(
  state: BookingState,
  identity: { account: string; name: string },
  now: number,
  start: number,
  party: number,
) {
  check(
    !state.reservations.some((r) => r.account === identity.account),
    "You already have an upcoming reservation.",
  );
  check(
    state.attempts.filter((a) => a.account === identity.account).length < 3,
    "Booking limit reached. Try again in 24 hours.",
  );
  check(
    Number.isInteger(party) && party >= 1 && party <= 4,
    "Choose 1 to 4 guests.",
  );
  check(
    slots(state, now).some((s) => s.start === start && s.available),
    "This slot is unavailable. Please choose another.",
  );
  state.reservations.push({ ...identity, id: randomUUID(), start, party });
  state.attempts.push({ account: identity.account, time: now });
}
export function prune(state: BookingState, now: number) {
  state.reservations = state.reservations.filter((r) => active(r, now));
  state.attempts = state.attempts.filter((a) => a.time > now - day);
}
