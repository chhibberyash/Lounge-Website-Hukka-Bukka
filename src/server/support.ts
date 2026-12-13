import type { App } from "firebase-admin/app";
import { check } from "./reservations";
// Use the same Firebase provisioning operation as firebase deploy --only auth.
// Only the server's application credentials can update the provider.
export async function updateSupport(app: App, email: string) {
  check(
    typeof email === "string" &&
      email.length <= 254 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    "Enter an authorized email address.",
  );
  check(
    !process.env.FIRESTORE_EMULATOR_HOST &&
      app.options.projectId === "hukka-bukka-lounge-9b47",
    "Provider settings are only available on the live project.",
  );
  const { access_token } = await app.options.credential!.getAccessToken();
  const headers = {
    Authorization: "Bearer " + access_token,
    "Content-Type": "application/json",
  };
  const body = {
    appNamespace: "1:555034989936:web:e7eed5f4864a031788ebb5",
    parent: "projects/" + app.options.projectId,
    webInput: {},
    firebaseAuthInput: {
      googleSigninProviderMode: "PROVIDER_ENABLED",
      googleSigninProviderConfig: {
        publicDisplayName: "Hukka Bukka",
        customerSupportEmail: email,
        oauthRedirectUris: [
          "https://hukka-bukka-lounge-9b47.firebaseapp.com/__/auth/handler",
        ],
      },
    },
  };
  const start = await fetch(
    "https://firebase.googleapis.com/v1alpha/firebase:provisionFirebaseApp",
    { method: "POST", headers, body: JSON.stringify(body) },
  );
  const result = await start.json();
  const failure =
    "Firebase could not apply this address. Check that it is authorized for this project.";
  check(start.ok && result.name && !result.error, failure);
  for (let i = 0; i < 45; i++) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const status = await fetch(
      "https://firebase.googleapis.com/v1beta1/" + result.name,
      { headers, cache: "no-store" },
    );
    const operation = await status.json();
    check(status.ok && !operation.error, failure);
    if (operation.done) return;
  }
  check(
    false,
    "Firebase is still processing the change. Verify the provider in Firebase before retrying.",
  );
}
