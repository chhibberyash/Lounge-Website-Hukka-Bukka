## Hukka Bukka lounge service

Use Node.js 24 or newer. Install with `npm ci`. Run `npm run dev` locally or `npm run build` and `npm start` on a Node host.

### Configuration

- Put distinct numeric `WAITER_PIN` and `BILLER_PIN` values in the private `.env.local` file. Staff links are deliberately absent from guest navigation. Bookmark `/waiter` and `/billing` separately.
- Set `FIREBASE_PROJECT_ID` to `hukka-bukka-lounge-9b47`. The server uses Firebase Admin with Google Application Default Credentials. This workstation uses a local credential file managed by the signed-in Firebase CLI. Never commit it or copy it to a deployment. Use a dedicated runtime identity with Firestore data access when hosting. Direct browser access is denied by `firestore.rules`.
- To test, start the Firebase Auth and Firestore emulators with `firebase emulators:start --only firestore,auth --project demo-lounge`. Set `FIRESTORE_EMULATOR_HOST=127.0.0.1:8091`, `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`, `NEXT_PUBLIC_AUTH_EMULATOR=http://127.0.0.1:9099`, and `FIREBASE_PROJECT_ID=demo-lounge` for the development process only. Remove those emulator variables for live builds and hosting.
- Google login is configured on Firebase Authentication. Add your public website domain to the authorized domains before launch. The Billing Settings form rechecks the biller PIN and requests a Google provider update through Firebase provisioning. This needs provider management permissions on the server. Set `SUPPORT_EMAIL` to the initial Google support contact. Successful updates are recorded in Firestore. Never use emulator tokens in production.
- The live menu, table list, active visits and recent receipts share the Firestore document `restaurant/live`. Receipts are also archived individually. Menu photos are compressed in the browser and stored separately, up to 900 KB per photo. Monitor the free quota and live document size as volume grows.
- Set `NEXT_PUBLIC_GUEST_ORIGIN` to the public HTTPS guest URL without a trailing slash before building if different from the billing site. The default QR links use the billing browser’s origin. Localhost links only work on that device.

### Deploying to Vercel

Add these environment variables to the Vercel project (Production): `WAITER_PIN`, `BILLER_PIN`, `SUPPORT_EMAIL`, `FIREBASE_PROJECT_ID` and `FIREBASE_SERVICE_ACCOUNT`. Set `FIREBASE_SERVICE_ACCOUNT` to the complete service account JSON from Firebase Console > Project settings > Service accounts > Generate new private key. Do not use `GOOGLE_APPLICATION_CREDENTIALS` on Vercel and never create a `NEXT_PUBLIC_` variable for the key. Locally, leave `FIREBASE_SERVICE_ACCOUNT` empty to keep using Application Default Credentials or the emulators. All menu, gallery, reservation, order, billing and session data lives in Firestore, so nothing depends on the server's disk.

### Photos

Uploads are resized and converted to WebP in the browser (menu photos up to 600 px wide and about 50–75 KB, gallery photos up to 1200 px and about 100–150 KB). Each upload is a Firestore document with its own ID, so the photo URL is its version: replacing a photo creates a new URL and deletes the old document in the same commit. Photo responses carry a one-year immutable cache for the browser and the Vercel CDN, and `&w=160` / `&w=320` return small WebP thumbnails made on first request and then cached. In Billing → Settings, **Optimise all images** re-encodes photos uploaded before this change; each one is swapped only after the new file is checked, and photos already small are skipped.

### Service flow

1. Open `/billing`. Add dishes, menu photos and INR prices in Menu. Use Settings to publish the restaurant address, Google Maps link, Instagram handle, phone number and public email. Blank fields stay hidden. The Google sign-in support email is separate. To add the sample menu, run `node --use-system-ca --env-file=.env.local scripts/sample-menu.cjs` against an initialized restaurant. The script skips existing dish names.
2. Billing → Table QR starts with tables 1–12. Each table has a random ID. Retire old number-only codes. Reprint the QR after editing or replacing an ID. Print from the guest-facing site and paste each QR with its ID underneath at the corresponding table.
3. Scan the table QR or enter the printed ID to open ordering directly. No guest login or waiter code is needed. The first order or call goes directly to `/waiter`. Check the guests are present before accepting. A copied QR can send a request but cannot occupy a free table or view an existing bill. Unaccepted requests expire after ten minutes. Guest access ends at payment, release or after two hours.
4. At `/book-a-table?reserve=1`, guests sign in using Google for one upcoming reservation of 1–4 people, with up to three bookings in 24 hours. Slots run hourly from 4 to 8 pm IST Tuesday–Sunday over the next 14 days with 30 minutes’ notice. The online limit is half the floor per slot. Staff should plan walk-in seating around the Reservations list. Waiters check guests in within 15 minutes either side of the slot and assign a free table. Unused reservations lapse automatically. Advance booking alone grants no ordering access.
5. Mark orders served in the waiter screen and send the bill to billing. Either role can print the bill and confirm payment after money has been received separately. This records payment and frees the table. History shows the last 50 payments. No payment gateway, taxes or service fees are configured. Sign out after service. Sessions expire after 12 hours.


Based on [Shariar Sheikh’s restaurant website](https://github.com/ShariarSheikh/resturant-website).
