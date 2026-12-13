/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Expand,
  Upload,
  X,
  Trash2,
} from "lucide-react";
import { label, thumb, type Picture } from "@/lounge";
import { SmartImage, preload } from "./SmartImage";
import type { Send } from "./Lounge";
import { compress } from "./Management";

export function Gallery({ photos, send }: { photos: Picture[]; send?: Send }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef(0);
  const [selected, select] = useState<Picture>();
  const [photo, setPhoto] = useState("");
  const [caption, setCaption] = useState("");
  const [loading, busy] = useState(false);
  const [error, warn] = useState("");
  function move(direction: number) {
    if (!photos.length) return;
    const i = photos.findIndex((p) => p.id === selected?.id);
    select(photos[(i + direction + photos.length) % photos.length]);
  }
  return (
    <div className="stack">
      <div className="spread">
        <div>
          <div className="kicker ornament">Hukka Bukka</div>
          <h2>Gallery</h2>
        </div>
      </div>
      {send && (
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            if (await send("addPhoto", { photo, caption })) {
              setPhoto("");
              setCaption("");
              form.reset();
            }
          }}
        >
          <label>
            Website photo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={loading}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                setPhoto("");
                warn("");
                if (!file) return;
                busy(true);
                try {
                  setPhoto(await compress(file, "gallery"));
                } catch {
                  warn("Choose a JPG, PNG or WebP up to 15 MB.");
                } finally {
                  busy(false);
                }
              }}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          {photo && (
            <img
              src={photo}
              alt="Upload preview"
              style={{ maxHeight: 220, objectFit: "contain" }}
            />
          )}
          <input
            aria-label="Photo caption"
            value={caption}
            required
            maxLength={100}
            placeholder="Photo caption"
            onChange={(e) => setCaption(e.target.value)}
          />
          <button
            className="btn gold"
            disabled={!photo || !caption.trim() || loading}
          >
            <Upload size={17} />
            {loading ? "Preparing photo…" : "Publish to gallery"}
          </button>
        </form>
      )}
      {!photos.length && (
        <p>
          {send ? "Upload the first gallery photo." : "Photos coming soon."}
        </p>
      )}
      <div className="mosaic">
        {photos.map((p) => (
          <div className="tile" key={p.id}>
            <button
              className="shot"
              data-photo={p.id}
              onClick={() => {
                select(p);
                dialog.current?.showModal();
              }}
            >
              <SmartImage src={p.photo} />
              <span>
                {p.caption}
                <Expand size={17} />
              </span>
            </button>
            {send && (
              <button
                className="roundClose"
                aria-label={"Remove " + p.caption}
                onClick={() => {
                  if (confirm("Remove “" + p.caption + "” from the website?"))
                    send("removePhoto", { id: p.id });
                }}
              >
                <Trash2 size={18} />
              </button>
            )}
          </div>
        ))}
      </div>
      <dialog
        className="viewer"
        ref={dialog}
        aria-label="Gallery photo"
        onClose={() => select(undefined)}
        onClick={(e) => {
          if (e.currentTarget === e.target) dialog.current?.close();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") move(1);
          if (e.key === "ArrowLeft") move(-1);
        }}
        onTouchStart={(e) => (start.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const delta = start.current - e.changedTouches[0].clientX;
          if (Math.abs(delta) > 55) move(Math.sign(delta));
        }}
      >
        <button
          className="roundClose"
          aria-label="Close photo"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        {selected && (
          <figure>
            <img src={selected.photo} alt={selected.caption} />
            <figcaption>{selected.caption}</figcaption>
          </figure>
        )}
      </dialog>
    </div>
  );
}

// App-style guest gallery: one photo at a time, swipe or tap to move, no page scroll.
export function GuestGallery({ photos }: { photos: Picture[] }) {
  const [index, set] = useState(0);
  const start = useRef(0);
  const strip = useRef<HTMLDivElement>(null);
  const count = photos.length;
  const current = Math.min(index, Math.max(count - 1, 0));
  const go = (direction: number) =>
    set((current + direction + count) % count);
  useEffect(() => {
    // fetch the neighbours once, so swiping is instant and nothing loads twice
    [1, -1].forEach((d) => {
      const next = photos[(current + d + count) % count];
      if (next) preload(next.photo);
    });
  }, [current, count, photos]);
  useEffect(() => {
    strip.current?.children[current]?.scrollIntoView({
      block: "nearest",
      inline: "center",
      behavior: "smooth",
    });
  }, [current]);
  if (!count)
    return (
      <div className="gView">
        <div className="kicker ornament">Hukka Bukka</div>
        <h2>Gallery</h2>
        <p>Photos coming soon.</p>
      </div>
    );
  const photo = photos[current];
  return (
    <div
      className="gView"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(1);
        if (e.key === "ArrowLeft") go(-1);
      }}
    >
      <div
        className="gStage"
        onTouchStart={(e) => (start.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const delta = start.current - e.changedTouches[0].clientX;
          if (Math.abs(delta) > 55) go(Math.sign(delta));
        }}
      >
        <SmartImage
          key={photo.id}
          priority
          src={photo.photo}
          alt={photo.caption}
        />
        <div className="gCaption">
          <div className="kicker">
            {label(current + 1)} / {label(count)}
          </div>
          {photo.caption}
        </div>
        {count > 1 && (
          <>
            <button
              className="gNav prev"
              aria-label="Previous photo"
              onClick={() => go(-1)}
            >
              <ChevronLeft />
            </button>
            <button
              className="gNav next"
              aria-label="Next photo"
              onClick={() => go(1)}
            >
              <ChevronRight />
            </button>
          </>
        )}
      </div>
      {count > 1 && (
        <div className="gStrip" ref={strip}>
          {photos.map((p, i) => (
            <button
              key={p.id}
              aria-label={p.caption}
              aria-current={i === current}
              onClick={() => set(i)}
            >
              <SmartImage src={thumb(p.photo, 160)} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
