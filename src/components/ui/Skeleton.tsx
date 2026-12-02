import { cn } from "@/lib/utils/cn";

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-[8px] bg-[var(--bg-raised)] border border-[var(--border-hairline)]",
        className,
      )}
    />
  );
}
