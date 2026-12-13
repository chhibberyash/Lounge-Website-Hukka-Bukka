// Browser-only helpers: resize and re-encode photos (WebP, JPEG fallback) to a size target.
export type PhotoKind = "menu" | "gallery";
export const photoTargets = {
  menu: { width: 600, min: 50_000, max: 75_000, floor: 320 },
  gallery: { width: 1200, min: 100_000, max: 150_000, floor: 640 },
} as const;
const LIMIT = 880_000; // the server accepts up to 900,000 bytes
const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

// Highest quality that stays under max; reports whether the target was reached.
// The lowest acceptable quality is tried first, so images that need shrinking are cheap to reject.
async function fit(canvas: HTMLCanvasElement, type: string, max: number) {
  const floor = await encode(canvas, type, 0.45);
  if (!floor) throw Error();
  if (floor.size > max) return { blob: floor, fits: false };
  const top = await encode(canvas, type, 0.92);
  if (top && top.size <= max) return { blob: top, fits: true };
  let low = 0.45,
    high = 0.92,
    best = floor;
  for (let i = 0; i < 5; i++) {
    const quality = (low + high) / 2;
    const blob = await encode(canvas, type, quality);
    if (blob && blob.size <= max) {
      best = blob;
      low = quality;
    } else high = quality;
  }
  return { blob: best, fits: true };
}

export async function compressBlob(
  source: Blob,
  kind: PhotoKind,
): Promise<Blob> {
  const { width: limit, max, floor } = photoTargets[kind];
  const image = await createImageBitmap(source);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d")!;
    let width = Math.min(image.width, limit);
    const lowest = Math.min(width, floor);
    let type = "";
    let smallest: Blob | undefined;
    for (;;) {
      canvas.width = width;
      canvas.height = Math.max(1, Math.round((image.height * width) / image.width));
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      // Older Safari silently returns PNG for WebP, so fall back to JPEG there.
      type ||=
        (await encode(canvas, "image/webp", 0.8))?.type === "image/webp"
          ? "image/webp"
          : "image/jpeg";
      const result = await fit(canvas, type, max);
      if (result.fits) return result.blob;
      smallest = result.blob;
      if (width <= lowest) break;
      // Size falls a little slower than width, so step by that ratio plus some slack.
      const jump = Math.pow(max / result.blob.size, 0.8) * 1.04;
      width = Math.max(lowest, Math.round(width * Math.min(0.97, jump)));
    }
    if (!smallest || smallest.size > LIMIT) throw Error();
    return smallest;
  } finally {
    image.close();
  }
}

export const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

// A decodable result is the only kind worth uploading.
export async function decodes(blob: Blob) {
  try {
    const image = await createImageBitmap(blob);
    const ok = image.width > 0 && image.height > 0;
    image.close();
    return ok;
  } catch {
    return false;
  }
}
