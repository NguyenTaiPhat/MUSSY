import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils/cn";

interface StateCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: "neutral" | "error";
  headingAs?: "h2" | "h3";
  className?: string;
}

export function StateCard({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  tone = "neutral",
  headingAs = "h2",
  className,
}: StateCardProps) {
  const Heading = headingAs;

  return (
    <div
      className={cn(
        "animate-modal-surface flex items-start gap-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6",
        className,
      )}
    >
      <Icon
        size={32}
        strokeWidth={1.4}
        aria-hidden="true"
        className={cn(
          "mt-0.5 shrink-0",
          tone === "error"
            ? "text-[var(--status-negative)]"
            : "text-[var(--text-muted)]",
        )}
      />
      <div className="min-w-0 flex-1 space-y-3">
        <div className="space-y-1">
          <Heading className="text-[15px] font-medium text-[var(--text-primary)]">
            {title}
          </Heading>
          <p className="text-[13px] leading-5 text-[var(--text-secondary)]">
            {description}
          </p>
        </div>
        {actionLabel && onAction && (
          <Button variant="secondary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
