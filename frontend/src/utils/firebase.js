import { initializeApp, getApps } from "firebase/app";
import {
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
} from "firebase/auth";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "driver-registration-app.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "driver-registration-app",
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "driver-registration-app.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "",
};

let confirmationStore = null;

export function isFirebaseWebConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.appId);
}

export function formatPhoneToE164(mobile) {
  const cleaned = String(mobile || "").trim().replace(/[\s\-()]/g, "");
  if (cleaned.startsWith("+")) return cleaned;
  if (/^[6-9]\d{9}$/.test(cleaned)) return `+91${cleaned}`;
  if (/^91[6-9]\d{9}$/.test(cleaned)) return `+${cleaned}`;
  return cleaned;
}

function getFirebaseAuthInstance() {
  if (!isFirebaseWebConfigured()) {
    throw new Error(
      "Firebase Web App credentials (VITE_FIREBASE_API_KEY / VITE_FIREBASE_APP_ID) are missing in frontend/.env."
    );
  }
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  return getAuth(app);
}

export function clearRecaptchaVerifier() {
  if (window.firebaseRecaptchaVerifier) {
    try {
      window.firebaseRecaptchaVerifier.clear();
    } catch {
      // Ignore cleanup errors
    }
    window.firebaseRecaptchaVerifier = null;
  }
}

function mapFirebaseAuthError(err) {
  const code = err?.code || "";
  if (code === "auth/configuration-not-found") {
    return new Error(
      `[${code}] Firebase Authentication is not initialized yet. Open Firebase Console -> driver-registration-app -> Authentication -> Get started -> Enable Phone.`
    );
  }
  if (code === "auth/operation-not-allowed") {
    return new Error(
      `[${code}] Phone Sign-In provider is disabled. Enable it in Firebase Console -> Authentication -> Sign-in method -> Phone.`
    );
  }
  if (code === "auth/billing-not-enabled") {
    return new Error(
      `[${code}] Real SMS requires Firebase Blaze billing. Add a test number in Firebase Console -> Authentication -> Sign-in method -> Phone -> Phone numbers for testing.`
    );
  }
  if (code === "auth/unauthorized-domain") {
    return new Error(
      `[${code}] Current host (${window.location.hostname}) is not in Firebase Authorized Domains. Open http://localhost:5173/login or add ${window.location.hostname} in Firebase Console -> Authentication -> Settings -> Authorized domains.`
    );
  }
  if (code === "auth/invalid-phone-number") {
    return new Error(`[${code}] Invalid mobile number format. Enter a valid 10-digit or E.164 number.`);
  }
  if (code === "auth/too-many-requests") {
    return new Error(`[${code}] Too many OTP attempts from this device/number. Please wait and try again.`);
  }
  if (code === "auth/invalid-verification-code") {
    return new Error(`[${code}] Incorrect OTP code entered. Please check and try again.`);
  }
  if (code === "auth/code-expired") {
    return new Error(`[${code}] OTP code has expired. Please request a new OTP.`);
  }
  return err;
}

export async function sendFirebasePhoneOtp(mobileNumber, containerId = "recaptcha-container") {
  const auth = getFirebaseAuthInstance();
  clearRecaptchaVerifier();

  const verifier = new RecaptchaVerifier(auth, containerId, {
    size: "invisible",
  });
  window.firebaseRecaptchaVerifier = verifier;

  const phoneE164 = formatPhoneToE164(mobileNumber);
  try {
    const confirmationResult = await signInWithPhoneNumber(auth, phoneE164, verifier);
    confirmationStore = confirmationResult;
    return {
      mobileNumber: phoneE164,
      confirmationResult,
    };
  } catch (err) {
    clearRecaptchaVerifier();
    throw mapFirebaseAuthError(err);
  }
}

export function hasPendingFirebaseConfirmation() {
  return Boolean(confirmationStore);
}

export async function confirmFirebasePhoneOtp(otpCode) {
  if (!confirmationStore) {
    throw new Error("OTP session expired or page was refreshed. Please request a new OTP.");
  }
  try {
    const credential = await confirmationStore.confirm(otpCode);
    const idToken = await credential.user.getIdToken();
    return idToken;
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
}
