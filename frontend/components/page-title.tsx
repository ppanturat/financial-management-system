import type { ReactNode } from "react";

export function PageTitle({ children }: { children: ReactNode }) {
  return (
    <h1 className="text-[30px] font-semibold text-forest-900">{children}</h1>
  );
}
