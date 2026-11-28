"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { peekArrival } from "./arrival";
import { BackgroundLights } from "./login/BackgroundLights";

/** Screens inside the app that keep the lights of the login instead of the regular background. */
const LIT_PATHS = ["/termos"];
/** At the end of the dive the lights are open at 1 + .9 × 1. */
const AFTER_WARP_SCALE = 1.9;

/** The login lights carried on to the screens that come right after it. */
export function RouteLights() {
  const pathname = usePathname();
  const [scale] = useState(() => (peekArrival()?.kind === "warp" ? AFTER_WARP_SCALE : undefined));
  if (!LIT_PATHS.includes(pathname)) {
    return null;
  }
  return <BackgroundLights fixed scale={scale} />;
}
