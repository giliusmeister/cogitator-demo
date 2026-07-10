import { useEffect, useState } from "react";
import { checkFirebaseReachable } from "../firebase/sessionRepository";

const FIREBASE_TIMEOUT_MS = 5000;
const POLL_MS = 60000;

export function useFirebaseReachability(ownerUid?: string, enabled = false) {
  const [firebaseReachable, setFirebaseReachable] = useState(true);
  const [isCheckingFirebase, setIsCheckingFirebase] = useState(false);

  useEffect(() => {
    if (!enabled || !ownerUid) {
      setFirebaseReachable(false);
      setIsCheckingFirebase(false);
      return;
    }

    let active = true;

    const check = async () => {
      setIsCheckingFirebase(true);

      try {
        await Promise.race([
          checkFirebaseReachable(ownerUid),
          new Promise((_, reject) =>
            window.setTimeout(() => reject(new Error("firebase-timeout")), FIREBASE_TIMEOUT_MS),
          ),
        ]);

        if (active) {
          setFirebaseReachable(true);
        }
      } catch {
        if (active) {
          setFirebaseReachable(false);
        }
      } finally {
        if (active) {
          setIsCheckingFirebase(false);
        }
      }
    };

    void check();
    const timerId = window.setInterval(() => {
      void check();
    }, POLL_MS);

    return () => {
      active = false;
      window.clearInterval(timerId);
    };
  }, [enabled, ownerUid]);

  return {
    firebaseReachable,
    isCheckingFirebase,
  };
}
