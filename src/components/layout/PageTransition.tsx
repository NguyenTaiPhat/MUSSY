"use client";

import { usePathname } from "@/lib/router";
import type { ReactNode } from "react";

export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div key={pathname} className="animate-page-enter w-full">
      {children}
    </div>
  );
}
