"use client";

import { useEffect } from "react";

export function NavigationRecovery() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) {
      return;
    }

    void navigator.serviceWorker.register("/wardflow-navigation-worker.js").catch(() => {
      // If registration is unavailable, the browser handles navigation normally.
    });
  }, []);

  return null;
}
