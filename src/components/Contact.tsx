import { useState } from "react";
import {
  ArrowUpRight,
  Instagram,
  Mail,
  MapPin,
  Phone,
  Save,
} from "lucide-react";
import { Contact, emptyContact } from "@/lounge";
import type { Send } from "./Lounge";

export function ContactLinks({ details }: { details?: Contact }) {
  if (!details || !Object.values(details).some(Boolean)) return null;
  const { address, maps, instagram, phone, email } = details;
  const directions =
    maps ||
    (address
      ? "https://www.google.com/maps/search/?api=1&query=" +
        encodeURIComponent(address)
      : "");
  return (
    <div className="contactLinks">
      {directions && (
        <a href={directions} target="_blank" rel="noopener noreferrer">
          <MapPin size={19} />
          <span>
            {address || "Find us on Google Maps"}
            {address && <small>Open in Google Maps</small>}
          </span>
          <ArrowUpRight size={16} />
        </a>
      )}
      {phone && (
        <a href={"tel:" + phone.replace(/[^\d+]/g, "")}>
          <Phone size={18} />
          {phone}
        </a>
      )}
      {email && (
        <a href={"mailto:" + email}>
          <Mail size={18} />
          {email}
        </a>
      )}
      {instagram && (
        <a
          href={"https://www.instagram.com/" + instagram + "/"}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Instagram size={19} />@{instagram}
          <ArrowUpRight size={16} />
        </a>
      )}
    </div>
  );
}

export function ContactEditor({
  details = emptyContact,
  send,
}: {
  details?: Contact;
  send: Send;
}) {
  const [saved, mark] = useState(false);
  return (
    <form
      className="stack panel"
      onChange={() => mark(false)}
      onSubmit={async (e) => {
        e.preventDefault();
        const contact = Object.fromEntries(new FormData(e.currentTarget));
        const result = await send("contact", { contact, previous: details });
        mark(!!result);
      }}
    >
      <div className="kicker">Guest website</div>
      <h3>Location & contact</h3>
      <p>
        These details appear on the home and contact pages. Clear any field to
        hide it.
      </p>
      <label>
        Restaurant address
        <input
          name="address"
          autoComplete="street-address"
          placeholder="Street, neighbourhood, city and PIN code"
          maxLength={250}
          defaultValue={details.address}
        />
      </label>
      <label>
        Google Maps link
        <input
          type="url"
          name="maps"
          placeholder="https://maps.app.goo.gl/…"
          maxLength={2048}
          defaultValue={details.maps}
        />
      </label>
      <label>
        Instagram
        <input
          name="instagram"
          placeholder="@yourhandle or profile URL"
          maxLength={300}
          defaultValue={details.instagram}
        />
      </label>
      <label>
        Phone number
        <input
          name="phone"
          type="tel"
          placeholder="Include the country code"
          autoComplete="tel"
          maxLength={30}
          defaultValue={details.phone}
        />
      </label>
      <label>
        Public email
        <input
          type="email"
          name="email"
          autoComplete="email"
          placeholder="Restaurant enquiries"
          maxLength={150}
          defaultValue={details.email}
        />
      </label>
      <div className="row">
        <button className="btn gold">
          <Save size={17} />
          Save contact details
        </button>
        <a href="/contact" target="_blank" className="back" rel="noreferrer">
          View contact page <ArrowUpRight size={16} />
        </a>
      </div>
      {saved && (
        <span role="status" className="free">
          Contact details saved.
        </span>
      )}
    </form>
  );
}
