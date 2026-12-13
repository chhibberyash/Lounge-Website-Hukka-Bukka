/* eslint-disable @next/next/no-img-element */
import { useRef, useState, type ReactNode } from "react";
import { ArrowRight, Minus, Plus, Search, Utensils } from "lucide-react";
import Link from "next/link";
import { categories, Dish, label, money, Snapshot, Visit } from "@/lounge";
import { compress } from "./Management";
import type { Send } from "./Lounge";
import { SmartImage } from "./SmartImage";

function Photo({ dish, priority }: { dish: Dish; priority?: boolean }) {
  return dish.photo ? (
    <SmartImage className="food" src={dish.photo} priority={priority} />
  ) : (
    <Utensils className="food" />
  );
}
function BookLink({
  book,
  className,
  children,
}: {
  book?: () => void;
  className: string;
  children: ReactNode;
}) {
  return book ? (
    <button className={className} onClick={book}>
      {children}
    </button>
  ) : (
    <Link className={className} href="/book-a-table">
      {children}
    </Link>
  );
}
export function Catalog({
  data,
  visit,
  send,
  done,
  initialCategory,
  book,
}: {
  data: Snapshot;
  visit?: Visit;
  send: Send;
  done: () => void;
  initialCategory?: string;
  book?: () => void;
}) {
  const catalog = useRef<HTMLDivElement>(null);
  const [category, set] = useState(
    initialCategory && categories.includes(initialCategory)
      ? initialCategory
      : "All",
  );
  const [search, query] = useState("");
  const [cart, update] = useState<Record<string, number>>({});
  const [review, toggle] = useState(false);

  if (!data.menu.length)
    return (
      <section className="panel stack">
        <div className="kicker ornament">Hukka Bukka</div>
        <h2>Our menu</h2>
        <p>
          {data.role
            ? "No dishes are available to order."
            : "Please ask your waiter about today’s selection."}
        </p>
        {!data.role && (
          <div className="row">
            <BookLink book={book} className="btn gold">
              {visit ? "Back to table" : "Book a Table"}
            </BookLink>
          </div>
        )}
      </section>
    );
  const ready = visit && !visit.billed;
  const shown = data.menu.filter(
    (d) =>
      d.available &&
      (review
        ? cart[d.id]
        : (category === "All" || category === d.category) &&
          d.name.toLowerCase().includes(search.toLowerCase())),
  );
  const items = data.menu
    .filter((d) => d.available && cart[d.id])
    .map((d) => ({ id: d.id, name: d.name, price: d.price, qty: cart[d.id] }));
  const sum = items.reduce((n, i) => n + i.price * i.qty, 0);
  return (
    <div ref={catalog} className="stack catalog">
      <div className="spread">
        <h2>{review ? "Your order" : "Our menu"}</h2>
        {!data.role && !visit?.draft && (
          <BookLink book={book} className="btn">
            {visit ? "Table " + label(visit.number) : "Book a table to order"}
            <ArrowRight size={16} />
          </BookLink>
        )}
      </div>
      {!review ? (
        <div className="spread">
          <div className="tabs">
            {["All", ...categories].map((c) => (
              <button
                key={c}
                className={category === c ? "on" : ""}
                onClick={() => set(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <label className="search">
            <Search size={17} />
            <input
              placeholder="Search menu"
              aria-label="Search menu"
              value={search}
              onChange={(e) => query(e.target.value)}
            />
          </label>
        </div>
      ) : (
        <button className="back" onClick={() => toggle(false)}>
          ← Keep browsing
        </button>
      )}
      <div className="dishes" key={category}>
        {shown.map((d, i) => (
          <div key={d.id} className="dish panel">
            <Photo dish={d} priority={i < 4} />
            <div className="info">
              <div className="spread">
                <b>{d.name}</b>
                <span className="amber">{money(d.price)}</span>
              </div>
              <p>{d.description}</p>
              {ready && (
                <div className="qty">
                  {!!cart[d.id] && (
                    <>
                      <button
                        aria-label={"Remove " + d.name}
                        onClick={() =>
                          update({ ...cart, [d.id]: cart[d.id] - 1 })
                        }
                      >
                        <Minus size={16} />
                      </button>
                      {cart[d.id]}
                    </>
                  )}
                  <button
                    aria-label={"Add " + d.name}
                    disabled={cart[d.id] >= 99}
                    onClick={() =>
                      update({ ...cart, [d.id]: (cart[d.id] || 0) + 1 })
                    }
                  >
                    <Plus size={16} />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      {!shown.length && (
        <p>{review ? "Your order is empty." : "No dishes found."}</p>
      )}
      {ready && sum > 0 && (
        <div className="checkout spread">
          <span>
            Table {label(visit.number)} · {money(sum)}
          </span>
          <button
            className="btn gold"
            onClick={async () => {
              if (!review) {
                toggle(true);
                const panel = catalog.current?.closest(".guestPane");
                if (panel) panel.scrollTop = 0;
                else window.scrollTo(0, 0);
                return;
              }
              if (await send("order", { id: visit.id, items })) {
                update({});
                toggle(false);
                done();
              }
            }}
          >
            {review ? "Place order" : "Review order"} <ArrowRight size={17} />
          </button>
        </div>
      )}
    </div>
  );
}

const empty: Dish = {
  name: "",
  id: "",
  description: "",
  price: 0,
  category: categories[0],
  available: true,
  photo: "",
};
export function Editor({ menu, send }: { menu: Dish[]; send: Send }) {
  const [dish, set] = useState<Dish>();
  const [reading, busy] = useState(false);
  const [error, message] = useState("");
  if (!dish)
    return (
      <>
        <div className="spread">
          <h2>Manage menu</h2>
          <button className="btn gold" onClick={() => set(empty)}>
            <Plus size={16} /> Add dish
          </button>
        </div>
        {!menu.length && (
          <p>
            Add your first dish with its price in rupees to publish it on the
            menu.
          </p>
        )}
        <div className="dishes">
          {menu.map((d) => (
            <button
              key={d.id}
              className="panel dish"
              onClick={() => {
                set(d);
                window.scrollTo(0, 0);
              }}
            >
              <Photo dish={d} />
              <div className="info">
                <b>{d.name}</b>
                <p>
                  {money(d.price)} · {d.available ? d.category : "Hidden"}
                </p>
              </div>
              <span className="amber">Edit</span>
            </button>
          ))}
        </div>
      </>
    );
  return (
    <form
      className="stack panel narrow"
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          await send("dish", {
            dish: {
              ...dish,
              price: Math.round(
                Number(new FormData(e.currentTarget).get("price")) * 100,
              ),
            },
          })
        )
          set(undefined);
      }}
    >
      <h2>{dish.id ? "Edit dish" : "Add dish"}</h2>
      <label>
        Dish name
        <input
          value={dish.name}
          onChange={(e) => set({ ...dish, name: e.target.value })}
          maxLength={80}
          required
        />
      </label>
      <label>
        Category
        <select
          value={dish.category}
          onChange={(e) => set({ ...dish, category: e.target.value })}
        >
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Price (₹)
        <input
          type="number"
          step="0.01"
          name="price"
          defaultValue={dish.price ? dish.price / 100 : ""}
          min="0.01"
          max="100000"
          required
        />
      </label>
      <label>
        Description
        <input
          value={dish.description}
          maxLength={250}
          onChange={(e) => set({ ...dish, description: e.target.value })}
        />
      </label>
      <label>
        Photo
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            message("");
            busy(true);
            try {
              const photo = await compress(file, "menu");
              set((prev) => prev && { ...prev, photo });
            } catch {
              message("Choose a valid JPEG, PNG or WebP up to 15 MB.");
            } finally {
              busy(false);
            }
          }}
        />
      </label>
      {error && <p>{error}</p>}
      {dish.photo && <Photo dish={dish} />}
      <label>
        <input
          type="checkbox"
          checked={dish.available}
          onChange={(e) => set({ ...dish, available: e.target.checked })}
        />{" "}
        Available to order
      </label>
      <div className="row">
        <button className="btn gold" disabled={reading || !!error}>
          Save dish
        </button>
        <button
          type="button"
          className="btn"
          disabled={reading}
          onClick={() => {
            set(undefined);
            message("");
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
