"use client";

import { Fragment, useLayoutEffect, useState, type ReactNode } from "react";

/**
 * Cache Components keeps a left page alive, state included. This remounts the
 * children after the page is hidden, so a "new" form always starts empty.
 */
export function FreshOnReturn({ children }: { children: ReactNode }) {
  const [visit, setVisit] = useState(0);
  useLayoutEffect(() => () => setVisit((n) => n + 1), []);
  return <Fragment key={visit}>{children}</Fragment>;
}
