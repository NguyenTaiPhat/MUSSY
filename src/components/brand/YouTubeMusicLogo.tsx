import { cn } from "@/lib/utils/cn";

interface YouTubeMusicLogoProps {
  size?: number;
  className?: string;
}

export function YouTubeMusicLogo({
  size = 16,
  className,
}: YouTubeMusicLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <circle cx="12" cy="12" r="11" fill="#FF0000" />
      <circle
        cx="12"
        cy="12"
        r="7.2"
        stroke="#FFFFFF"
        strokeWidth="1.25"
        fill="none"
      />
      <path d="M10.2 8.7L15.6 12L10.2 15.3V8.7Z" fill="#FFFFFF" />
    </svg>
  );
}
