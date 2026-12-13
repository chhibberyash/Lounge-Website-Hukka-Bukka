import { useState } from "react";
import { ImageDown } from "lucide-react";
import type { Snapshot } from "@/lounge";
import type { Send } from "./Lounge";
import {
  compressBlob,
  decodes,
  photoTargets,
  toDataUrl,
  type PhotoKind,
} from "@/imageTools";

type Item = {
  target: "dish" | "gallery";
  kind: PhotoKind;
  id: string;
  photo: string;
};
const size = (n: number) =>
  n > 1e6 ? (n / 1e6).toFixed(1) + " MB" : Math.round(n / 1e3) + " KB";

// Re-encodes every stored photo in the browser, one at a time. A photo is swapped only
// when the new file decodes, is clearly smaller, and the server confirms the old URL
// is still the current one, so nothing is lost if a run stops half way.
export function ImageOptimizer({
  data,
  send,
}: {
  data: Snapshot;
  send: Send;
}) {
  const [running, run] = useState(false);
  const [progress, setProgress] = useState("");
  const [summary, setSummary] = useState("");
  const items: Item[] = [
    ...data.menu
      .filter((d) => d.photo)
      .map((d) => ({ target: "dish" as const, kind: "menu" as const, id: d.id, photo: d.photo })),
    ...data.gallery.map((p) => ({
      target: "gallery" as const,
      kind: "gallery" as const,
      id: p.id,
      photo: p.photo,
    })),
  ];
  async function optimise() {
    run(true);
    setSummary("");
    const token = sessionStorage.getItem("hb.Biller") || "";
    let changed = 0,
      kept = 0,
      failed = 0,
      saved = 0;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      setProgress("Checking photo " + (i + 1) + " of " + items.length + "…");
      try {
        const response = await fetch(item.photo);
        if (!response.ok) throw Error();
        const original = await response.blob();
        const { max } = photoTargets[item.kind];
        if (original.type === "image/webp" && original.size <= max) {
          kept++;
          continue;
        }
        const next = await compressBlob(original, item.kind);
        if (next.size > original.size * 0.9 || !(await decodes(next))) {
          kept++;
          continue;
        }
        const reply = await fetch("/api/lounge", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + token,
          },
          body: JSON.stringify({
            action: "replacePhoto",
            target: item.target,
            id: item.id,
            previous: item.photo,
            photo: await toDataUrl(next),
          }),
        });
        if (!reply.ok) throw Error();
        changed++;
        saved += original.size - next.size;
      } catch {
        failed++;
      }
    }
    setProgress("");
    setSummary(
      items.length +
        " photos checked · " +
        changed +
        " optimised · " +
        kept +
        " already fine" +
        (failed ? " · " + failed + " skipped (unchanged)" : "") +
        (saved > 0 ? " · saved " + size(saved) : ""),
    );
    await send("");
    run(false);
  }
  return (
    <div className="panel stack">
      <div className="kicker">Website photos</div>
      <h3>Optimise images</h3>
      <p>
        Converts existing menu and gallery photos to smaller WebP files. Each
        photo is replaced only after the new copy is checked, and photos that
        are already small are left alone.
      </p>
      <div className="row">
        <button
          type="button"
          className="btn gold"
          disabled={running || !items.length}
          onClick={optimise}
        >
          <ImageDown size={17} />
          {running ? "Optimising…" : "Optimise all images"}
        </button>
      </div>
      <p role="status" aria-live="polite" className={summary ? "free" : ""}>
        {progress || summary || (!items.length ? "No photos uploaded yet." : "")}
      </p>
    </div>
  );
}
