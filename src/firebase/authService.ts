import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  setPersistence,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { firebaseAuth } from "./client";

const SAVED_EMAIL_KEY = "cbt-cogitator-firebase-email";

export type FirebaseAuthMode = "signIn" | "signUp";

export function getSavedFirebaseEmail(): string {
  return localStorage.getItem(SAVED_EMAIL_KEY) ?? "";
}

export function saveFirebaseEmail(email: string) {
  localStorage.setItem(SAVED_EMAIL_KEY, email.trim().toLowerCase());
}

function getAuthErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }

  const code = (error as { code?: unknown }).code;
  if (typeof code === "string") {
    return code;
  }

  const message = (error as { message?: unknown }).message;
  if (typeof message === "string" && message.includes("EMAIL_EXISTS")) {
    return "auth/email-already-in-use";
  }

  return undefined;
}

function isRetryableSignInCode(code: string | undefined) {
  return (
    code === "auth/user-not-found" ||
    code === "auth/invalid-login-credentials" ||
    code === "auth/invalid-credential"
  );
}

async function signInFirst(email: string, password: string) {
  let signInErrorCode: string | undefined;

  try {
    const credential = await signInWithEmailAndPassword(firebaseAuth!, email, password);
    return { credential, created: false };
  } catch (error) {
    signInErrorCode = getAuthErrorCode(error);
    if (!isRetryableSignInCode(signInErrorCode)) {
      throw error;
    }
  }

  try {
    const credential = await createUserWithEmailAndPassword(firebaseAuth!, email, password);
    return { credential, created: true };
  } catch (error) {
    const code = getAuthErrorCode(error);
    if (code !== "auth/email-already-in-use") {
      throw error;
    }

    if (signInErrorCode === "auth/invalid-credential") {
      throw new Error("Firebase Auth rejected the credentials. Check Email/Password auth and the password for this account.");
    }

    const credential = await signInWithEmailAndPassword(firebaseAuth!, email, password);
    return { credential, created: false };
  }
}

async function signUpFirst(email: string, password: string) {
  try {
    const credential = await createUserWithEmailAndPassword(firebaseAuth!, email, password);
    return { credential, created: true };
  } catch (error) {
    const code = getAuthErrorCode(error);
    if (code !== "auth/email-already-in-use") {
      throw error;
    }
  }

  const credential = await signInWithEmailAndPassword(firebaseAuth!, email, password);
  return { credential, created: false };
}

export async function authenticateWithEmailPassword(params: {
  email: string;
  password: string;
  mode: FirebaseAuthMode;
}) {
  if (!firebaseAuth) {
    throw new Error("Firebase Auth is not configured.");
  }

  const email = params.email.trim().toLowerCase();
  const password = params.password;

  await setPersistence(firebaseAuth, browserLocalPersistence);
  saveFirebaseEmail(email);

  if (params.mode === "signIn") {
    return signInFirst(email, password);
  }

  return signUpFirst(email, password);
}
