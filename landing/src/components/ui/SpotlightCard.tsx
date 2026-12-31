import { useRef, type HTMLAttributes, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

interface SpotlightCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  className?: string;
}

export function SpotlightCard({ children, className, onPointerMove, ...props }: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement>(null);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      ref.current.style.setProperty("--mouse-x", `${e.clientX - rect.left}px`);
      ref.current.style.setProperty("--mouse-y", `${e.clientY - rect.top}px`);
    }
    onPointerMove?.(e);
  };

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      className={cn("spotlight-card rounded-[16px]", className)}
      {...props}
    >
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}
