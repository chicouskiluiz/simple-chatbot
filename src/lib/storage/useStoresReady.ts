"use client";

import { useEffect, useState } from "react";
import { loadStores } from "./store";

export function useStoresReady() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    loadStores().then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  return ready;
}
