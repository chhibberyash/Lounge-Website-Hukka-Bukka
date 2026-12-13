import {
  Pause,
  Play,
  ArrowRight,
  ArrowUpRight,
  Clock3,
  Menu,
  ScanLine,
  X,
  CalendarDays,
} from "lucide-react";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import room from "@/assets/sliderimg1.png";
import pizza from "@/assets/menupage.jpg";
import bar from "@/assets/sliderimg5.jpg";
import { ContactLinks } from "./Contact";
import { label, Contact } from "@/lounge";

export function Monogram() {
  return (
    <svg
      viewBox="0 0 56 56"
      width="49"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
    >
      <path
        d="M28 1 51 14V42L28 55 5 42V14Z M28 5 47 16V40L28 51 9 40V16Z"
        strokeWidth=".9"
      />
      <path
        d="M16 17h8m-4 0v22m-4 0h8m-4-12h10m-4-10h9c8 0 8 10 0 10h-5 5c9 0 9 12 0 12h-9m4-22v22"
        strokeWidth="2"
      />
    </svg>
  );
}
export type GuestView = "Menu" | "Our Lounge" | "Gallery" | "Contact" | "Book";
export type Intent = "scan" | "reserve" | "oldcode";
export type ShowView = (
  view: GuestView,
  category?: string,
  intent?: Intent,
) => void;
export function Header({
  page,
  table,
  show,
}: {
  page: string;
  table?: number;
  show: ShowView;
}) {
  const drawer = useRef<HTMLDialogElement>(null);
  const start = useRef(0);
  const links = [
    ["Home", "/"],
    ["Menu", null],
    ["Our Lounge", null],
    ["Gallery", null],
    ["Contact", null],
  ] as const;
  const active = page === "Hours" ? "Contact" : page;
  const [open, toggle] = useState(false);
  const staff = page === "Biller" || page === "Waiter";
  function navigation(mobile = false) {
    return links.map(([name, url], i) => {
      const props = {
        className: name === active ? "active" : "",
        style: mobile ? { animationDelay: i * 45 + "ms" } : undefined,
      };
      const content = mobile ? (
        <>
          <small>{label(i + 1)}</small>
          {name}
          <ArrowUpRight size={19} />
        </>
      ) : (
        name
      );
      return url === null ? (
        <button
          key={name}
          {...props}
          aria-haspopup="dialog"
          onClick={() => {
            drawer.current?.close();
            show(name);
          }}
        >
          {content}
        </button>
      ) : (
        <Link
          key={name}
          href={url}
          {...props}
          onClick={() => drawer.current?.close()}
        >
          {content}
        </Link>
      );
    });
  }
  return (
    <header className="mast">
      <Link href="/" className="brand">
        <Monogram />
        <span>Hukka Bukka</span>
      </Link>
      {staff ? (
        <span className="kicker">
          {page === "Biller" ? "Billing" : "Waiter"}
        </span>
      ) : (
        <>
          <nav>{navigation()}</nav>
          <dialog
            ref={drawer}
            className="drawer"
            aria-label="Navigation"
            onClose={() => toggle(false)}
            onClick={(e) => {
              if (e.target === e.currentTarget) drawer.current?.close();
            }}
            onTouchStart={(e) => (start.current = e.touches[0].clientX)}
            onTouchEnd={(e) => {
              if (e.changedTouches[0].clientX - start.current > 85)
                drawer.current?.close();
            }}
          >
            <div
              className="drawerBody"
              style={{
                backgroundImage:
                  "linear-gradient(#100d09aa,#14100dfc 31%,#100d0a 75%),url(" +
                  bar.src +
                  ")",
              }}
            >
              <div className="spread">
                <div className="brand">
                  <Monogram />
                  Hukka Bukka
                </div>
                <button
                  className="roundClose"
                  aria-label="Close navigation"
                  onClick={() => drawer.current?.close()}
                >
                  <X size={21} />
                </button>
              </div>
              <nav aria-label="Explore">{navigation(true)}</nav>
              <div className="drawerBottom">
                <button
                  className="btn gold"
                  onClick={() => {
                    drawer.current?.close();
                    show("Book", undefined, table ? undefined : "scan");
                  }}
                >
                  <ScanLine size={19} />
                  {table ? "Table " + label(table) : "Scan Table QR"}
                </button>
                {!table && (
                  <button
                    className="btn"
                    onClick={() => {
                      drawer.current?.close();
                      show("Book");
                    }}
                  >
                    <CalendarDays size={18} />
                    Book a Table
                  </button>
                )}
                <div className="row">
                  <Clock3 size={15} />
                  Tue – Sun · 4 pm – 8 pm
                </div>
              </div>
            </div>
          </dialog>
          <div className="actions">
            <button className="btn gold" onClick={() => show("Book")}>
              <CalendarDays size={17} />
              {table ? "Table " + label(table) : "Book a Table"}
            </button>
            <button
              className="mobile"
              aria-label="Toggle navigation"
              aria-expanded={open}
              onClick={() => {
                drawer.current?.showModal();
                toggle(true);
              }}
            >
              <Menu size={21} />
            </button>
          </div>
        </>
      )}
    </header>
  );
}

const slides = [
  {
    image: "/lounge.webp",
    title: "Smoked Old Fashioned",
    type: "Signature cocktail",
  },
  { image: pizza.src, title: "Italian Pizza", type: "Chef’s selection" },
  { image: room.src, title: "The Dining Room", type: "Our lounge" },
];
export function Welcome({
  show,
  covered,
}: {
  show: ShowView;
  covered: boolean;
}) {
  const [slide, set] = useState(0);
  const [paused, pause] = useState(false);
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => pause(motion.matches);
    sync();
    motion.addEventListener("change", sync);
    return () => motion.removeEventListener("change", sync);
  }, []);
  const current = slides[slide];
  return (
    <>
      <section className="hero">
        {slides.map((item, i) => (
          <div
            key={item.title}
            className={"scene s" + i + (i === slide ? " showing" : "")}
            style={{ backgroundImage: "url(" + item.image + ")" }}
          />
        ))}
        <div className="intro">
          <div className="kicker ornament">Restaurant &amp; Lounge</div>
          <h1>
            Hukka <em>Bukka</em>
          </h1>
          <p>
            Share a meal, try a signature cocktail, and settle in for the
            evening.
          </p>
          <div className="row">
            <button onClick={() => show("Menu")} className="btn gold">
              Explore Menu <ArrowRight size={19} />
            </button>
            <button
              onClick={() => show("Book", undefined, "scan")}
              className="btn glass"
            >
              <ScanLine size={20} /> Scan Table QR
            </button>
          </div>
        </div>
        <div className="heroBase">
          <div className="controls">
            <button
              aria-label={paused ? "Play slideshow" : "Pause slideshow"}
              onClick={() => pause(!paused)}
            >
              {paused ? <Play size={15} /> : <Pause size={15} />}
            </button>
            <span>{label(slide + 1)}</span>
            <div className={paused || covered ? "track paused" : "track"}>
              <b
                key={slide}

                onAnimationEnd={() => set((i) => (i + 1) % slides.length)}
              />
            </div>
            {label(slides.length)}
          </div>
          <button
            key={slide}
            onClick={() =>
              slide === 2
                ? show("Our Lounge")
                : show("Menu", slide ? "Dinner" : "Drinks")
            }
            className="caption"
          >
            <div>
              <div className="kicker">{current.type}</div>
              {current.title}
            </div>
            <ArrowUpRight size={20} />
          </button>
        </div>
      </section>
    </>
  );
}

export function About({
  show,
  hours = false,
  contact,
}: {
  show: ShowView;
  hours?: boolean;
  contact?: Contact;
}) {
  return (
    <section className="about wrap">
      <div
        className="room"
        style={{ backgroundImage: "url(" + (hours ? bar.src : room.src) + ")" }}
      />
      <div className="stack">
        <div className="kicker ornament">Hukka Bukka</div>
        <h2>{hours ? "Hours & contact" : "Our lounge"}</h2>
        <p>
          Settle into a candlelit table for dinner, gather friends for
          cocktails, or share a few starters at the bar.
        </p>
        <div className="row">
          <Clock3 size={19} /> Tuesday – Sunday · 4 pm – 8 pm
        </div>
        <p>Closed on Mondays</p>
        <ContactLinks details={contact} />
        <div className="row">
          <button className="btn gold" onClick={() => show("Book")}>
            Book a Table <ArrowRight size={18} />
          </button>
          <button onClick={() => show("Menu")} className="btn">
            View menu
          </button>
        </div>
      </div>
    </section>
  );
}
