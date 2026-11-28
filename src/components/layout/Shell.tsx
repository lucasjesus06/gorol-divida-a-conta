import type { ReactNode } from "react";
import { Backdrop } from "@/components/layout/Backdrop";
import { Logo } from "@/components/layout/Logo";
import { ScreenEnter } from "@/components/motion/ScreenEnter";
import { BackgroundLights } from "@/components/motion/login/BackgroundLights";
import { cn } from "@/lib/utils";

export function Shell({
  children,
  className,
  back,
  right,
  hideLogo,
  center,
  lights,
}: {
  children: ReactNode;
  className?: string;
  back?: ReactNode;
  right?: ReactNode;
  hideLogo?: boolean;
  /** Puts the content in the middle of the page, below the header. It stays reachable by scrolling when the keyboard takes space. */
  center?: boolean;
  /** The access screens keep the wandering lights of the login instead of the regular background. */
  lights?: boolean;
}) {
  return (
    <div className="relative min-h-dvh bg-background bg-page-glow">
      {lights ? <BackgroundLights fixed /> : <Backdrop />}
      <div
        className={cn(
          "relative mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-10 pt-6",
          className,
        )}
      >
        <header className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {back}
            {!hideLogo && <Logo />}
          </div>
          {right}
        </header>
        {center ? (
          <ScreenEnter className="my-auto flex w-full flex-col">{children}</ScreenEnter>
        ) : (
          <ScreenEnter className="flex flex-1 flex-col">{children}</ScreenEnter>
        )}
      </div>
    </div>
  );
}
