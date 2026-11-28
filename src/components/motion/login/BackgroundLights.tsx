import type { Ref } from "react";
import { cn } from "@/lib/utils";
import "./BackgroundLights.css";

/**
 * The lights that wander behind the login and the access screens. The parent can move the whole layer
 * (the login moves it against the logo and opens it during the dive) through `ref`.
 */
export function BackgroundLights({ ref, className, scale, fixed }: { ref?: Ref<HTMLDivElement>; className?: string; scale?: number; /** Stays put while the page scrolls. */ fixed?: boolean }) {
  return (
    <div ref={ref} aria-hidden className={cn("lights", className)} style={{ ...(scale ? { transform: `scale(${scale})` } : {}), ...(fixed ? { position: "fixed" } : {}) }}>
      <i className={"lights-l1"} />
      <i className={"lights-l2"} />
      <i className={"lights-l3"} />
      <i className={"lights-l4"} />
      <i className={"lights-l5"} />
      <i className={"lights-l6"} />
    </div>
  );
}
