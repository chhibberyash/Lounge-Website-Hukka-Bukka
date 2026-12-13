// Run explicitly against an initialized restaurant with server-side application credentials.
const { initializeApp } = require("firebase-admin/app");
const { initializeFirestore } = require("firebase-admin/firestore");
const sharp = require("sharp");
const { randomUUID } = require("node:crypto");
const pictures = [
  ["A table for two", "src/assets/sliderimg1.png"],
  ["From the oven", "src/assets/menupage.jpg"],
  ["Golden hour", "public/lounge.webp"],
  ["At the bar", "src/assets/sliderimg5.jpg"],
  ["Window seats", "src/assets/sliderimg4.jpg"],
  ["Inside the lounge", "src/assets/sliderimg2.jpg"],
];
async function main() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error("Set FIREBASE_PROJECT_ID");
  const db = initializeFirestore(initializeApp({ projectId }), {
    preferRest: !process.env.FIRESTORE_EMULATOR_HOST,
  });
  const live = db.doc("restaurant/live");
  const samples = await Promise.all(
    pictures.map(async ([caption, source], i) => {
      const ref = live.collection("photos").doc();
      const bytes = await sharp(source)
        .resize(1400, 1200, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 84 })
        .toBuffer();
      if (bytes.length > 900000) throw Error("Image too large");
      return {
        ref,
        bytes,
        item: {
          caption,
          id: "sample-" + i,
          photo: "/api/lounge?photo=" + ref.id,
        },
      };
    }),
  );
  const count = await db.runTransaction(async (tx) => {
    const doc = await tx.get(live);
    if (!doc.exists)
      throw new Error("Initialize the restaurant before adding photos.");
    const gallery = doc.get("gallery") || [];
    const additions = samples.filter(
      (s) => !gallery.some((d) => d.id === s.item.id),
    );
    for (const s of additions) tx.create(s.ref, { bytes: s.bytes });
    if (additions.length)
      tx.update(live, {
        gallery: [...gallery, ...additions.map((s) => s.item)],
      });
    return additions.length;
  });
  console.log("Sample photos added:", count);
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
