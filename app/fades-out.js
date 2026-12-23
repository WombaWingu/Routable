"use client";

import { useLayoutEffect } from "react";
import { ghost } from "./motion";

/** What stands over the map fades where it stood when it's taken away. (Strict Mode takes it away once as it comes, while it can't be seen yet.) */
export function useFadesOut(ref) {
  useLayoutEffect(() => { const el = ref.current; return () => { if (getComputedStyle(el).opacity > 0) ghost(el); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
