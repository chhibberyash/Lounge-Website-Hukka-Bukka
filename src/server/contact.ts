import type { Contact } from "@/lounge";
import { check, InputError } from "./reservations";

export function parseContact(input: unknown): Contact {
  check(input && typeof input === "object", "Invalid contact details.");
  function get(key: keyof Contact, max: number) {
    const val = (input as Record<string, unknown>)[key];
    check(
      typeof val === "string" && val.trim().length <= max,
      "Please check the " + key + " field.",
    );
    return val.trim();
  }
  const address = get("address", 250);
  const phone = get("phone", 30);
  const email = get("email", 150);
  const maps = get("maps", 2048);
  const profile = get("instagram", 300);
  check(
    !phone ||
      (/^\+?[\d ()-]+$/.test(phone) &&
        /^\d{7,15}$/.test(phone.replace(/\D/g, ""))),
    "Enter a valid phone number with 7 to 15 digits.",
  );
  check(
    !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    "Enter a valid public email address.",
  );
  if (maps) {
    let url: URL;
    try {
      url = new URL(maps);
    } catch {
      throw new InputError("Paste a valid Google Maps link.");
    }
    const { hostname, pathname } = url;
    check(
      url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        !url.port &&
        ((["maps.app.goo.gl", "maps.google.com", "maps.google.co.in"].includes(
          hostname,
        ) &&
          url.href.length > url.origin.length + 1) ||
          ([
            "google.com",
            "www.google.com",
            "google.co.in",
            "www.google.co.in",
            "goo.gl",
          ].includes(hostname) &&
            /^\/maps(?:\/|$)/.test(pathname)) ||
          (hostname === "share.google" && pathname.length > 1)),
      "Use an HTTPS link copied from Google Maps.",
    );
  }
  const instagram =
    profile.match(
      /^(?:(?:https?:\/\/)?(?:www\.)?instagram\.com\/|@)?([a-z\d_](?:[a-z\d_.]{0,28}[a-z\d_])?)\/?(?:\?[^\s]*)?$/i,
    )?.[1] || "";
  check(
    !profile || (instagram && !instagram.includes("..")),
    "Enter an Instagram handle or profile URL.",
  );
  return { address, phone, email, maps, instagram };
}
