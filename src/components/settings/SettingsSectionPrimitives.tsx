import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export function ToggleSwitch({
  checked,
  onChange,
  ariaLabel,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "mussy-focus-ring relative inline-flex h-[22px] w-10 shrink-0 cursor-pointer items-center rounded-full border transition-[background-color,border-color] duration-150 ease-[var(--ease-smooth-out)] disabled:cursor-not-allowed disabled:opacity-45",
        checked
          ? "border-[var(--accent)] bg-[var(--accent)]"
          : "border-[var(--border-hairline)] bg-[var(--bg-raised)]",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none inline-block h-4 w-4 rounded-full shadow-sm transition-transform duration-150 ease-[var(--ease-smooth-out)]",
          checked
            ? "translate-x-[20px] bg-white"
            : "translate-x-[2px] bg-[var(--text-secondary)]",
        )}
      />
    </button>
  );
}

export interface SegmentedOption<T extends string> {
  id: T;
  label: ReactNode;
  ariaLabel?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
  className,
}: {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex flex-wrap items-center gap-0.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--seg-track)] p-0.5",
        disabled && "pointer-events-none opacity-45",
        className,
      )}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            aria-label={opt.ariaLabel}
            disabled={disabled}
            onClick={() => onChange(opt.id)}
            className={cn(
              "mussy-focus-ring inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] px-3 text-[12.5px] font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-150",
              active
                ? "bg-[var(--seg-active)] text-[var(--text-primary)] shadow-sm"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function SettingsGroup({
  title,
  description,
  headerAction,
  children,
}: {
  title: string;
  description?: string;
  headerAction?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
        <div className="space-y-0.5">
          <h2 className="text-[15px] font-medium tracking-[-0.01em] text-[var(--text-primary)]">
            {title}
          </h2>
          {description ? (
            <p className="text-[12.5px] text-[var(--text-muted)]">
              {description}
            </p>
          ) : null}
        </div>
        {headerAction ? <div className="shrink-0">{headerAction}</div> : null}
      </div>

      <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)]">
        {children}
      </div>
    </section>
  );
}

export function SettingsToggleRow({
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4 px-4 py-3.5 transition-colors duration-150",
        !disabled && "hover:bg-[var(--bg-raised)]/40",
        disabled && "opacity-50",
      )}
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-[13.5px] font-medium text-[var(--text-primary)]">
          {label}
        </p>
        {description ? (
          <p className="text-[12px] leading-relaxed text-[var(--text-secondary)]">
            {description}
          </p>
        ) : null}
      </div>
      <ToggleSwitch
        checked={checked}
        onChange={onChange}
        ariaLabel={label}
        disabled={disabled}
      />
    </div>
  );
}

export function SettingsControlRow({
  label,
  description,
  children,
  stackOnMobile = false,
  disabled = false,
}: {
  label: string;
  description?: string;
  children: ReactNode;
  stackOnMobile?: boolean;
  disabled?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex justify-between gap-3 px-4 py-3.5",
        stackOnMobile ? "flex-col sm:flex-row sm:items-center" : "items-center",
        disabled && "opacity-50",
      )}
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-[13.5px] font-medium text-[var(--text-primary)]">
          {label}
        </p>
        {description ? (
          <p className="text-[12px] leading-relaxed text-[var(--text-secondary)]">
            {description}
          </p>
        ) : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
