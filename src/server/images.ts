// Small cached variants of stored photos, made on demand and cached by the Vercel CDN.
export const thumbWidths = [160, 320];
export async function thumbnail(bytes: Buffer, width: number) {
  try {
    const sharp = (await import("sharp")).default;
    return await sharp(bytes)
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 70 })
      .toBuffer();
  } catch {
    return undefined;
  }
}
