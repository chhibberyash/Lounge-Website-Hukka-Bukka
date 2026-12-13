import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from "firebase-admin/app";

// Reads FIREBASE_SERVICE_ACCOUNT: the full service account JSON (raw or base64).
// Server-side only. Never use a NEXT_PUBLIC_ variable for this value.
function serviceAccount(): ServiceAccount | undefined {
  let raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) return;
  if (!raw.startsWith("{")) {
    try {
      raw = Buffer.from(raw, "base64").toString("utf8");
    } catch {
      /* handled below */
    }
  }
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT is not valid JSON. Paste the whole service account file.",
    );
  }
  const { project_id, client_email, private_key } = json as Record<
    string,
    string
  >;
  if (!project_id || !client_email || !private_key)
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT is missing project_id, client_email or private_key.",
    );
  return {
    projectId: project_id,
    clientEmail: client_email,
    // Hosting dashboards often store the key's newlines as the two characters \n.
    privateKey: private_key.replace(/\\n/g, "\n"),
  };
}

export function adminApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
  const account = emulator ? undefined : serviceAccount();
  const projectId = process.env.FIREBASE_PROJECT_ID || account?.projectId;
  if (account)
    return initializeApp({ credential: cert(account), projectId });
  // Local development: emulators need no credentials, otherwise fall back to
  // Google Application Default Credentials (GOOGLE_APPLICATION_CREDENTIALS).
  if (!emulator && process.env.VERCEL)
    throw new Error(
      "Set FIREBASE_SERVICE_ACCOUNT in the Vercel project environment variables.",
    );
  return initializeApp(
    emulator ? { projectId } : { credential: applicationDefault(), projectId },
  );
}
