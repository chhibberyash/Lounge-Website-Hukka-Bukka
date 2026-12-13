import { updateSupport } from "@/server/support";
import { thumbnail, thumbWidths } from "@/server/images";
import { createHash, randomUUID, randomBytes } from "node:crypto";
import { adminApp } from "@/server/firebaseAdmin";
import { initializeFirestore, Transaction } from "firebase-admin/firestore";
import type { NextApiRequest, NextApiResponse } from "next";
import { parseContact } from "@/server/contact";
import {
  categories,
  Dish,
  Picture,
  Role,
  Visit,
  Snapshot,
  Contact,
  emptyContact,
} from "@/lounge";

export const config = { api: { bodyParser: { sizeLimit: "3mb" } } };
import {
  InputError,
  check,
  google,
  BookingState,
  slots,
  visible,
  reserve,
  active,
  prune,
} from "@/server/reservations";
type RecordVisit = Visit & {
  owner?: string;
  expires?: number;
};
const makeId = () => randomBytes(8).toString("hex").toUpperCase();

type State = BookingState & {
  contact?: Contact;
  supportEmail?: string;
  invoiceCounter?: number;
  tableIds: Record<string, string>;
  visits: RecordVisit[];
  requests: RecordVisit[];
  menu: Dish[];
  gallery: Picture[];
  tables: number[];
  recent: RecordVisit[];
  sessions: { key: string; role: Role; until: number }[];
};
const app = adminApp();
const db = initializeFirestore(app, {
  preferRest: !process.env.FIRESTORE_EMULATOR_HOST,
});
const live = db.doc("restaurant/live");
const photos = live.collection("photos");
// On Vercel every request reaches the function through the platform proxy, so the
// socket address is shared. Vercel sets x-forwarded-for itself, so it can be trusted there.
function clientAddress(req: NextApiRequest) {
  const forwarded = process.env.VERCEL
    ? String(req.headers["x-forwarded-for"] || "")
        .split(",")[0]
        .trim()
    : "";
  return forwarded || req.socket.remoteAddress || "";
}
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
function clean({ owner, expires, ...v }: RecordVisit & { pass?: unknown }) {
  const { pass, ...safe } = v;
  return safe;
}
function unpack(data: FirebaseFirestore.DocumentData | undefined): State {
  const state: State = (data as State) || {
    tableIds: {},
    reservations: [],
    attempts: [],
    visits: [],
    requests: [],
    menu: [],
    gallery: [],
    tables: Array.from({ length: 12 }, (_, i) => i + 1),
    recent: [],
    sessions: [],
  };
  state.gallery ??= [];
  state.requests ??= [];
  state.reservations ??= [];
  state.attempts ??= [];
  state.tableIds ??= {};
  return state;
}
// Share reads across polling clients. Mutations always use fresh transactional reads.
let cache: { until: number; promise: Promise<State> } | undefined;
function readState() {
  if (!cache || cache.until <= Date.now())
    cache = {
      until: Date.now() + 2500,
      promise: live.get().then((s) => unpack(s.data())),
    };
  return cache.promise;
}
function upload(value: string, tx: Transaction) {
  const match = String(value).match(
    /^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/=]+)$/,
  );
  check(match, "Choose a valid photo.");
  const bytes = Buffer.from(match[2], "base64");
  const valid =
    match[1] === "jpeg"
      ? bytes[0] === 255 && bytes[1] === 216
      : bytes.toString("latin1", 0, 4) === "RIFF" &&
        bytes.toString("latin1", 8, 12) === "WEBP";
  check(
    bytes.length <= 900000 && valid,
    "Image too large. Choose a smaller photo.",
  );
  const ref = photos.doc();
  tx.create(ref, {
    bytes,
    type: "image/" + match[1],
    size: bytes.length,
    created: Date.now(),
  });
  // Every upload gets a new ID, so the URL is a version: replacing a photo never
  // reuses a URL, and cached copies of the old one are simply no longer referenced.
  return "/api/lounge?photo=" + ref.id;
}
function removePhoto(url: string, tx: Transaction) {
  if (url.startsWith("/api/lounge?photo="))
    tx.delete(photos.doc(url.split("=")[1]));
}
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  res.setHeader("Cache-Control", "private,no-store");
  try {
    if (req.method === "GET" && typeof req.query.photo === "string") {
      const id = req.query.photo;
      const width = Number(req.query.w) || 0;
      if (!/^[a-zA-Z0-9]{20}$/.test(id) || (width && !thumbWidths.includes(width)))
        return res.status(404).end();
      // A photo's bytes never change for a given ID, so the ID is the ETag.
      const etag = '"' + id + (width ? "-" + width : "") + '"';
      const forever = "public, max-age=31536000, immutable";
      if (req.headers["if-none-match"] === etag) {
        res.setHeader("Cache-Control", forever);
        res.setHeader("ETag", etag);
        return res.status(304).end();
      }
      const image = await photos.doc(id).get();
      if (!image.exists) {
        res.setHeader("Cache-Control", "public, max-age=30");
        return res.status(404).end();
      }
      let body: Buffer = image.get("bytes");
      let type: string = image.get("type") || "image/jpeg";
      let cache = forever;
      if (width) {
        const small = await thumbnail(body, width);
        if (small) {
          body = small;
          type = "image/webp";
        } else cache = "public, max-age=3600"; // fall back to the original, briefly
      }
      res.setHeader("Content-Type", type);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", cache);
      // Vercel's CDN keeps it for a year too, keyed by the full URL (ID and width).
      if (cache === forever)
        res.setHeader("Vercel-CDN-Cache-Control", "max-age=31536000");
      res.setHeader("ETag", etag);
      return res.send(body);
    }
    if (
      req.method !== "POST" ||
      !req.headers["content-type"]?.startsWith("application/json")
    )
      return res.status(405).end();
    const b = req.body || {},
      action = b.action;
    let guest = req.cookies.hb;
    if (!guest) {
      guest = randomUUID();
      res.setHeader(
        "Set-Cookie",
        "hb=" +
          guest +
          "; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400" +
          (req.headers["x-forwarded-proto"] === "https" ? "; Secure" : ""),
      );
    }
    const now = Date.now();
    let token = req.headers.authorization?.slice(7) || "";

    const owner = hash(guest);
    if (action === "login" || action === "support") {
      const ref = live
        .collection("attempts")
        .doc(hash(clientAddress(req)));
      const accepted = await db.runTransaction(async (tx) => {
        const attempts = ((await tx.get(ref)).get("times") || []) as number[];
        const times = attempts.filter((t) => t > now - 60000);
        check(times.length < 8, "Try again in one minute.");
        const valid =
          (action === "login" || b.role === "Biller") &&
          ["Waiter", "Biller"].includes(b.role) &&
          !!b.pin &&
          process.env[b.role.toUpperCase() + "_PIN"] === b.pin;
        tx.set(ref, { times: valid ? [] : [...times, now] });
        return valid;
      });
      if (!accepted)
        return res.status(403).json({ error: "Incorrect staff PIN." });
      if (action === "login") token = randomUUID();
      else {
        const current = unpack((await live.get()).data());
        check(
          current.sessions.some(
            (s) =>
              s.key === hash(token) && s.role === "Biller" && s.until > now,
          ),
        );
        await updateSupport(app, b.email);
      }
    }
    const key = hash(token);
    const identity = ["reserve", "cancelBooking", "myBooking"].includes(action)
      ? await google(b.googleToken)
      : undefined;
    const write = action && !["myBooking", "join"].includes(action);
    const state = write
      ? await db.runTransaction(async (tx) => {
          const state = unpack((await tx.get(live)).data());
          const { visits, menu, tables, tableIds } = state;
          for (const n of tables) tableIds[n] ??= makeId();
          prune(state, now);
          state.requests = state.requests.filter((r) => r.expires! > now);
          for (const v of visits) {
            if (v.expires && v.expires <= now) {
              delete v.owner;
              delete v.expires;
            }
            if ("pass" in v) delete v.pass;
          }
          state.sessions = state.sessions.filter(
            (s) => s.until > now && !(action === "logout" && s.key === key),
          );
          if (action === "login")
            state.sessions.push({ key, role: b.role, until: now + 43200000 });
          const role = state.sessions.find((s) => s.key === key)?.role;
          if (action === "contact") {
            check(role === "Biller");
            const previous = parseContact(b.previous);
            const current = state.contact || emptyContact;
            check(
              (Object.keys(emptyContact) as (keyof Contact)[]).every(
                (k) => previous[k] === current[k],
              ),
              "Contact details changed on another device. Reopen Settings before saving.",
            );
            state.contact = parseContact(b.contact);
          } else if (action === "support") {
            check(role === "Biller");
            state.supportEmail = b.email;
          } else if (action === "reserve" && identity) {
            reserve(state, identity, now, b.start, b.party);
          } else if (
            action === "cancelBooking" ||
            action === "cancelReservation"
          ) {
            const idx = state.reservations.findIndex((r) => r.id === b.id);
            check(
              idx >= 0 &&
                (action === "cancelReservation"
                  ? role
                  : identity?.account === state.reservations[idx].account),
              "Reservation unavailable.",
            );
            state.reservations.splice(idx, 1);
          } else if (
            action === "accept" ||
            action === "decline" ||
            action === "withdraw"
          ) {
            const request = state.requests.find((r) => r.id === b.id);
            check(
              request &&
                (action === "withdraw"
                  ? request.owner === owner
                  : role === "Waiter"),
              "This request has already closed.",
            );
            if (action === "accept") {
              const current = visits.find((v) => v.number === request.number);
              check(
                !current?.owner && !current?.billed,
                "This table already has an active guest.",
              );
              const visit =
                current ||
                ({
                  id: request.id,
                  number: request.number,
                  orders: [],
                  billed: false,
                  called: false,
                } as RecordVisit);
              visit.owner = request.owner;
              visit.expires = now + 7200000;
              visit.orders.push(...request.orders);
              visit.called = visit.called || request.called;
              if (!current) visits.push(visit);
              state.requests = state.requests.filter(
                (r) => r.number !== request.number,
              );
            } else state.requests = state.requests.filter((r) => r !== request);
          } else if (
            ["addTable", "editTable", "deleteTable", "rotateId"].includes(
              action,
            )
          ) {
            check(role === "Biller");
            if (action !== "addTable") {
              check(tables.includes(b.previous), "Table no longer exists.");
              check(
                !visits.some((v) => v.number === b.previous),
                "Busy tables cannot be changed.",
              );
              if (action === "deleteTable") {
                const cap = Math.floor((tables.length - 1) / 2);
                check(
                  !state.reservations.some(
                    (r) =>
                      state.reservations.filter(
                        (other) => other.start === r.start,
                      ).length > cap,
                  ),
                  "Existing reservations need this table.",
                );
              }
              state.requests = state.requests.filter(
                (r) => r.number !== b.previous,
              );
              delete tableIds[b.previous];
              tables.splice(tables.indexOf(b.previous), 1);
            }
            if (action !== "deleteTable") {
              check(
                Number.isInteger(b.number) && b.number >= 1 && b.number <= 9999,
                "Choose a number from 1 to 9999.",
              );
              check(!tables.includes(b.number), "That table already exists.");
              tableIds[b.number] = makeId();
              tables.push(b.number);
              tables.sort((a, b) => a - b);
            }
          } else if (action === "addPhoto") {
            check(role === "Biller");
            check(
              typeof b.caption === "string" &&
                b.caption.trim() &&
                b.caption.length <= 100,
              "Enter a caption up to 100 characters.",
            );
            state.gallery.unshift({
              id: randomUUID(),
              caption: b.caption.trim(),
              photo: upload(b.photo, tx),
            });
          } else if (action === "removePhoto") {
            check(role === "Biller");
            const index = state.gallery.findIndex((p) => p.id === b.id);
            check(index >= 0, "Photo already removed.");
            removePhoto(state.gallery.splice(index, 1)[0].photo, tx);
          } else if (action === "replacePhoto") {
            check(role === "Biller");
            const list: { id: string; photo: string }[] | undefined =
              b.target === "gallery"
                ? state.gallery
                : b.target === "dish"
                  ? menu
                  : undefined;
            const item = list?.find((x) => x.id === b.id);
            check(item, "That photo no longer exists.");
            check(
              item.photo === b.previous,
              "This photo changed on another device. Reload and try again.",
            );
            // New ID for the new file; the old document is deleted in the same commit.
            const old = item.photo;
            item.photo = upload(b.photo, tx);
            removePhoto(old, tx);
          } else if (action === "dish") {
            check(role === "Biller");
            const d = b.dish;
            check(
              d &&
                typeof d.name === "string" &&
                d.name.trim() &&
                d.name.length <= 80 &&
                typeof d.description === "string" &&
                d.description.length <= 250 &&
                categories.includes(d.category) &&
                Number.isSafeInteger(d.price) &&
                d.price > 0 &&
                d.price <= 10000000,
              "Check dish details and price.",
            );
            const old = menu.find((x) => x.id === d.id);
            check(!d.id || old);
            let photo = old?.photo || "";
            if (d.photo !== photo) {
              removePhoto(photo, tx);
              photo = upload(d.photo, tx);
            }
            const item = {
              id: old?.id || randomUUID(),
              name: d.name.trim(),
              description: d.description.trim(),
              price: d.price,
              category: d.category,
              photo,
              available: !!d.available,
            };
            if (old) Object.assign(old, item);
            else menu.unshift(item);
          } else if (action === "seat") {
            check(role === "Waiter", "A waiter must open the table.");
            check(tables.includes(b.number), "Invalid table number.");
            check(
              !visits.some((v) => v.number === b.number),
              "Table is busy. Please choose another.",
            );
            if (b.booking) {
              const idx = state.reservations.findIndex(
                (r) => r.id === b.booking,
              );
              check(
                idx >= 0 && state.reservations[idx].start <= now + 15 * 60000,
                "Check-in opens 15 minutes before the slot.",
              );
              state.reservations.splice(idx, 1);
            }
            visits.push({
              id: randomUUID(),
              number: b.number,

              orders: [],
              called: false,
              billed: false,
            });
          } else if (action && !["login", "logout"].includes(action)) {
            let v = visits.find((v) => v.id === b.id);
            // Scanning never occupies a table. A guest's first order or call goes to the waiter.
            if (!v && !role && (action === "order" || action === "call")) {
              const n = tables.find((n) => tableIds[n] === b.id);
              check(
                n && typeof b.id === "string",
                "Please scan your table QR again.",
              );
              check(
                !visits.some(
                  (x) =>
                    x.owner === owner ||
                    (x.number === n && (x.owner || x.billed)),
                ),
                "This table already has an active order.",
              );
              check(
                !state.requests.some((x) => x.owner === owner),
                "Your request is already with the waiter.",
              );
              check(
                state.requests.filter((x) => x.number === n).length < 4,
                "Please ask your waiter for help with this order.",
              );
              v = {
                id: randomUUID(),
                number: n,
                orders: [],
                called: false,
                billed: false,
                owner,
                expires: now + 600000,
                pending: true,
              };
              state.requests.push(v);
            }
            check(
              v && (role || v.owner === owner),
              "This table session has ended.",
            );
            const waiter = role === "Waiter";
            switch (action) {
              case "call":
                check(!role);
                v.called = true;
                break;
              case "attend":
                check(waiter);
                v.called = false;
                break;
              case "release":
                check(waiter && !v.orders.length);
                visits.splice(visits.indexOf(v), 1);
                break;
              case "order": {
                check(
                  (waiter || !role) &&
                    !v.billed &&
                    Array.isArray(b.items) &&
                    b.items.length &&
                    b.items.length <= 100,
                );
                if (!role) {
                  check(
                    !v.orders.some((o) => o.source === "Guest" && !o.served),
                    "Please wait for your current order to be served.",
                  );
                  check(
                    b.items.length <= 12 &&
                      b.items.reduce(
                        (n: number, i: { qty: number }) => n + i.qty,
                        0,
                      ) <= 20,
                    "Please ask your waiter for orders over 12 dishes or 20 items.",
                  );
                }
                const lines = b.items.map(
                  (i: {
                    id: string;
                    qty: number;
                    price: number;
                    name: string;
                  }) => {
                    const d = menu.find((x) => x.id === i.id);
                    check(
                      d?.available &&
                        d.price === i.price &&
                        d.name === i.name &&
                        Number.isInteger(i.qty) &&
                        i.qty > 0 &&
                        i.qty <= 99,
                      "Menu changed. Please review your order.",
                    );
                    return { name: d.name, qty: i.qty, price: d.price };
                  },
                );
                v.orders.push({
                  id: randomUUID(),
                  time: now,
                  source: waiter ? "Waiter" : "Guest",
                  served: false,
                  lines,
                });
                break;
              }
              case "serve": {
                const order = v.orders.find((o) => o.id === b.order);
                check(waiter && order && !v.billed);
                order.served = true;
                break;
              }
              case "bill":
                check(
                  waiter && v.orders.length && v.orders.every((o) => o.served),
                );
                if (!v.invoice) {
                  state.invoiceCounter = (state.invoiceCounter ?? 0) + 1;
                  v.invoice = {
                    number:
                      "HB-" + String(state.invoiceCounter).padStart(6, "0"),
                    issued: now,
                    contact: state.contact || emptyContact,
                  };
                }
                v.billed = true;
                break;
              case "pay":
                check(role && v.billed);

                const receipt = { ...v, paid: now, by: role };
                tx.create(live.collection("receipts").doc(v.id), receipt);
                state.recent.unshift(receipt);
                state.recent = state.recent.slice(0, 50);
                visits.splice(visits.indexOf(v), 1);
                break;
              default:
                throw new Error("Unknown action.");
            }
          }

          tx.set(live, state);
          return state;
        })
      : await readState();
    if (write) cache = undefined;
    const role = state.sessions.find(
      (s) => s.key === key && s.until > now,
    )?.role;
    const requests = state.requests.filter((r) => r.expires! > now);
    const visibleVisits = state.visits
      .filter((v) => role || (v.owner === owner && v.expires! > now))
      .map(clean);
    if (!role) {
      const request = requests.find((r) => r.owner === owner);
      if (request) visibleVisits.push(clean(request));
      if (
        !visibleVisits.length &&
        typeof b.tableId === "string" &&
        /^[0-9A-F]{16}$/.test(b.tableId)
      ) {
        const number = state.tables.find(
          (n) => state.tableIds[n] === b.tableId,
        );
        if (
          number &&
          !state.visits.some(
            (v) =>
              v.number === number &&
              (v.billed || (v.owner && v.expires! > now)),
          )
        ) {
          visibleVisits.push({
            id: b.tableId,
            number,
            orders: [],
            called: false,
            billed: false,
            draft: true,
          });
        } else if (action === "join" && number)
          throw new InputError("This table is already in use.");
      }
      if (action === "join")
        check(
          visibleVisits.length,
          "Table ID not found. Check the ID under the QR.",
        );
    }
    const response: Snapshot = {
      contact: state.contact || emptyContact,
      role,
      tables: role ? state.tables : [],
      now,
      supportEmail:
        role === "Biller"
          ? state.supportEmail || process.env.SUPPORT_EMAIL
          : undefined,
      tableIds: role === "Biller" ? state.tableIds : undefined,
      requests: role === "Waiter" ? requests.map(clean) : undefined,
      reservations: role
        ? state.reservations.filter((r) => active(r, now)).map(visible)
        : undefined,
      slots: slots(state, now),
      mine: identity
        ? state.reservations
            .filter((r) => active(r, now) && r.account === identity.account)
            .map(visible)[0] || null
        : undefined,
      gallery: state.gallery,
      menu: state.menu.filter((d) => role === "Biller" || d.available),
      busy: role ? state.visits.map((v) => v.number) : [],
      visits: visibleVisits,
      history: (role
        ? state.recent
        : state.recent
            .filter((v) => v.owner === owner && v.paid! > now - 86400000)
            .slice(0, 1)
      ).map(clean),
    };
    res.json({ ...response, token: action === "login" ? token : undefined });
  } catch (e) {
    if (e instanceof InputError)
      return res.status(400).json({ error: e.message });
    console.error(
      "Firestore request failed",
      e instanceof Error ? e.message : "unknown error",
    );
    res.status(503).json({ error: "Service unavailable. Please try again." });
  }
}
