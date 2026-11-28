import { cn } from "@/lib/utils";

const hues = ["--primary", "--mint-deep", "--primary-deep", "--accent"] as const;

/** The color of a person without a photo, from their name; the same everywhere the person appears. */
export function avatarColor(name: string) {
  return `var(${hues[name.charCodeAt(0) % hues.length]})`;
}

export function Avatar({
  name,
  className,
  size = "md",
  src,
}: {
  name: string;
  className?: string;
  size?: "sm" | "md" | "xl";
  /** The person's photo, when they have one and the viewer may see it. */
  src?: string | null;
}) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-bold text-primary-foreground ring-2 ring-background",
        size === "sm" ? "h-8 w-8 text-xs" : size === "xl" ? "h-24 w-24 text-3xl" : "h-11 w-11 text-sm",
        className,
      )}
      style={{ backgroundColor: avatarColor(name) }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed storage link that expires; next/image would cache it
        <img src={src} alt="" className="size-full rounded-full object-cover" />
      ) : (
        name.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}
