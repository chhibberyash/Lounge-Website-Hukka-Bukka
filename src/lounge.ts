export type Picture = { id: string; caption: string; photo: string };
export const categories = ["Starters", "Breakfast", "Dinner", "Drinks"];
export type Dish = {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  photo: string;
  available: boolean;
};
export type Line = { name: string; price: number; qty: number };
export type Order = {
  id: string;
  time: number;
  source: "Guest" | "Waiter";
  served: boolean;
  lines: Line[];
};
export type Visit = {
  draft?: boolean;
  pending?: boolean;
  id: string;
  number: number;
  orders: Order[];
  called: boolean;
  billed: boolean;
  invoice?: { number: string; issued: number; contact: Contact };
  paid?: number;
  by?: string;
};
export type Role = "Waiter" | "Biller";
export type Reservation = {
  id: string;
  name: string;
  party: number;
  start: number;
};
export type Slot = { start: number; available: boolean };
export const slotLabel = (start: number) =>
  new Date(start).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
export const emptyContact = {
  address: "",
  phone: "",
  email: "",
  maps: "",
  instagram: "",
};
export type Contact = typeof emptyContact;
export type Snapshot = {
  contact?: Contact;
  supportEmail?: string;
  tableIds?: Record<string, string>;
  requests?: Visit[];
  reservations?: Reservation[];
  slots?: Slot[];
  mine?: Reservation | null;
  now?: number;
  menu: Dish[];
  gallery: Picture[];
  busy: number[];
  tables: number[];
  visits: Visit[];
  history: Visit[];
  role?: Role;
};
export const total = (v: Visit) =>
  v.orders.flatMap((o) => o.lines).reduce((n, l) => n + l.price * l.qty, 0);
export const money = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    n / 100,
  );
export const label = (n: number) => String(n).padStart(2, "0");
// Small cached variant of a stored photo (widths the server allows: 160, 320).
export const thumb = (url: string, width: number) =>
  url.startsWith("/api/lounge?photo=") ? url + "&w=" + width : url;
