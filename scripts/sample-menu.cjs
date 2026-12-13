// Run explicitly against an initialized restaurant with server-side application credentials.
const { initializeApp } = require("firebase-admin/app");
const { initializeFirestore } = require("firebase-admin/firestore");
const sharp = require("sharp");
const { randomUUID } = require("node:crypto");
const dishes = [
  [
    "Italian Pizza",
    "Dinner",
    449,
    "Stone-baked pizza with mozzarella, fresh herbs and a crisp crust.",
    "src/assets/menupage.jpg",
  ],
  [
    "Smoked Old Fashioned",
    "Drinks",
    549,
    "Whisky, orange peel and bitters over a single cube of ice.",
    "public/lounge.webp",
  ],
  [
    "Garden Club Sandwich",
    "Starters",
    249,
    "Toasted multigrain bread with cucumber, tomato and coriander chutney.",
    "src/assets/starters/img1.png",
  ],
  [
    "Berry Pancakes",
    "Breakfast",
    299,
    "A warm stack with seasonal berries and maple syrup.",
    "src/assets/breakfast/img1.png",
  ],
  [
    "Lounge Burger",
    "Dinner",
    349,
    "Grilled veggie patty, crisp lettuce and house sauce on a sesame bun.",
    "src/assets/dinner/img3.png",
  ],
  [
    "Citrus Cooler",
    "Drinks",
    179,
    "Orange, lime and sparkling water with a pinch of black salt.",
    "src/assets/drinks/img3.png",
  ],
  [
    "Chilli Lime Greens",
    "Starters",
    219,
    "Mixed leaves and crunchy vegetables tossed in a lime dressing.",
    "src/assets/starters/img2.png",
  ],
  [
    "Berry Smoothie Bowl",
    "Breakfast",
    279,
    "Chilled fruit and yoghurt topped with berries, kiwi and seeds.",
    "src/assets/breakfast/img2.png",
  ],
];
async function main() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error("Set FIREBASE_PROJECT_ID");
  const db = initializeFirestore(initializeApp({ projectId }), {
    preferRest: !process.env.FIRESTORE_EMULATOR_HOST,
  });
  const live = db.doc("restaurant/live");
  const samples = await Promise.all(
    dishes.map(async ([name, category, rupees, description, source], i) => {
      const ref = live.collection("photos").doc();
      const bytes = await sharp(source)
        .resize(640, 640, {
          fit: "cover",
          position: i === 1 ? "east" : "centre",
          withoutEnlargement: true,
        })
        .jpeg({ quality: 90 })
        .toBuffer();
      return {
        ref,
        bytes,
        item: {
          name,
          category,
          price: rupees * 100,
          description,
          available: true,
          id: randomUUID(),
          photo: "/api/lounge?photo=" + ref.id,
        },
      };
    }),
  );
  const count = await db.runTransaction(async (tx) => {
    const doc = await tx.get(live);
    if (!doc.exists)
      throw new Error("Initialize the restaurant before adding dishes.");
    const menu = doc.get("menu");
    const additions = samples.filter(
      (s) =>
        !menu.some((d) => d.name.toLowerCase() === s.item.name.toLowerCase()),
    );
    for (const s of additions) tx.create(s.ref, { bytes: s.bytes });
    if (additions.length)
      tx.update(live, { menu: [...menu, ...additions.map((s) => s.item)] });
    return additions.length;
  });
  console.log("Sample dishes added:", count);
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
