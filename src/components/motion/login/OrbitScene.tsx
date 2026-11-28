"use client";

import { createContext, useContext, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type RefObject } from "react";
import { useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { haptic } from "../haptics";
import { clamp, durations, easeInCubic, easeOutCubic, haptics, logoSpring, RUBBER_BAND, staggers } from "../tokens";
import { BackgroundLights } from "./BackgroundLights";
import "./OrbitScene.css";

/** What the login form can ask of the scene. */
export type OrbitControl = {
  /** A kick on the logo spring (the little jump when the code is right). */
  impulse(velocityY: number): void;
  /** The dive into the orbit; `onFlash` comes with the flash and `onEnd` when the next screen should come in. */
  startWarp(callbacks: { onFlash(): void; onEnd(): void }): void;
};

const SPLASH_KEY = "gorole:splash";
/** The opening: the gradient leaves and the logo goes to its place at 750 ms; the form comes in at 1100 ms. */
const SPLASH_MS = 750;
const FORM_MS = 1100;
/** The flash comes 350 ms before the dive ends, and the next screen 150 ms before it. */
const FLASH_BEFORE_END = 350;
const NEXT_BEFORE_END = 150;

type ItemType = "sparkle" | "avatar" | "chopp" | "diamond" | "nota" | "coin";
/** The 16 orbit items, in the prototype order. */
const ITEMS: [ItemType, string?, number?][] = [
  ["sparkle"], ["avatar", "L", 0], ["chopp"], ["diamond"], ["nota"], ["coin"], ["avatar", "M", 1], ["sparkle"],
  ["diamond"], ["avatar", "J", 2], ["chopp"], ["coin"], ["nota"], ["sparkle"], ["avatar", "B", 3], ["diamond"],
];
const STAR_COUNT = 70;
const STAR_COLORS = ["orbit-star-white", "orbit-star-white", "orbit-star-glow", "orbit-star-mint"];
const AVATAR_COLORS = ["orbit-av0", "orbit-av1", "orbit-av2", "orbit-av3"];

const LoginIntroContext = createContext(false);
/** True once the opening is over and the form should come in. */
export function useLoginIntro() {
  return useContext(LoginIntroContext);
}

const OrbitControlContext = createContext<RefObject<OrbitControl | null> | null>(null);
/** The scene the form is in, to make the logo jump and to start the dive. */
export function useOrbitControl() {
  return useContext(OrbitControlContext);
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function SparkleIcon() {
  return (
    <svg viewBox="0 0 24 24">
      <path fill="currentColor" d="M12 0c.6 7.2 4.8 11.4 12 12-7.2.6-11.4 4.8-12 12-.6-7.2-4.8-11.4-12-12C7.2 11.4 11.4 7.2 12 0Z" />
    </svg>
  );
}

function OrbitItem({ type, letter, hue }: { type: ItemType; letter?: string; hue?: number }) {
  const className = cn("orbit-item", `orbit-${type}`, type === "avatar" && AVATAR_COLORS[hue ?? 0]);
  if (type === "sparkle") return <div className={className}><SparkleIcon /></div>;
  if (type === "avatar") return <div className={className}>{letter}</div>;
  if (type === "chopp") return <div className={className}>🍺</div>;
  if (type === "coin") return <div className={className}>R$</div>;
  if (type === "nota") {
    return (
      <div className={className}>
        <b>NFC-e</b>
        <i />
        <i />
        <i />
      </div>
    );
  }
  return <div className={className} />;
}

type Body = { el: HTMLElement; depth: number; rx: number; ry: number; a0: number; speed: number; bob: number; bobS: number; ph: number; rot: number };
type Star = { el: HTMLElement; a0: number; r: number; k: number; sp: number; base: number; tw: number; ph: number; size: number };

/**
 * The login stage: wandering lights, the orbit of rolê things around the logo, the stars and the logo you can
 * drag. Everything is computed frame by frame with the formulas of the prototype (app.js). With reduced
 * motion nothing orbits, floats or dives.
 */
export function OrbitScene({ children }: { children: ReactNode }) {
  const control = useRef<OrbitControl>(null);
  const reduce = useReducedMotion() ?? false;
  const [splashing, setSplashing] = useState(true);
  const [entered, setEntered] = useState(false);
  const [warping, setWarping] = useState(false);
  const [flashing, setFlashing] = useState(false);
  const lights = useRef<HTMLDivElement>(null);
  const orbit = useRef<HTMLDivElement>(null);
  const logo = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  const state = useRef({ x: 0, y: 0, vx: 0, vy: 0, drag: false, bx: 0, by: 0, sx: 0, sy: 0, lt: 0, hold: 0, warpOn: false, warpT0: 0, introT: 0 });

  useImperativeHandle(control, () => ({
    impulse(velocityY) {
      state.current.vy = velocityY;
    },
    startWarp({ onFlash, onEnd }) {
      if (reduce) {
        onEnd();
        return;
      }
      const s = state.current;
      s.drag = false;
      s.warpOn = true;
      s.warpT0 = performance.now();
      setWarping(true);
      haptic(haptics.start);
      timers.current.push(
        window.setTimeout(() => {
          setFlashing(true);
          onFlash();
        }, durations.warp - FLASH_BEFORE_END),
        window.setTimeout(onEnd, durations.warp - NEXT_BEFORE_END),
      );
    },
  }), [reduce]);

  // The opening plays once per visit; coming back to the login in the same session skips it.
  const splashSeen = useRef<boolean | null>(null);
  useEffect(() => {
    if (splashSeen.current === null) {
      try {
        splashSeen.current = sessionStorage.getItem(SPLASH_KEY) === "1";
        sessionStorage.setItem(SPLASH_KEY, "1");
      } catch {
        splashSeen.current = false;
      }
      state.current.introT = performance.now();
    }
    const skip = splashSeen.current || reduce;
    const all = timers.current;
    all.push(window.setTimeout(() => setSplashing(false), skip ? 0 : SPLASH_MS));
    all.push(window.setTimeout(() => setEntered(true), skip ? 0 : FORM_MS));
    return () => all.forEach((timer) => window.clearTimeout(timer));
  }, [reduce]);

  useEffect(() => {
    const field = orbit.current;
    if (!field) return;
    const itemEls = [...field.querySelectorAll<HTMLElement>(".orbit-item")];
    const bodies: Body[] = itemEls.map((el, i) => {
      const depth = rnd(0.35, 1);
      el.style.zIndex = depth > 0.82 ? "6" : "2"; // the closest ones pass in front of the logo
      el.style.filter = `blur(${((1 - depth) * 2.4).toFixed(1)}px)`;
      const rx = rnd(110, 178);
      const type = ITEMS[i]?.[0];
      return {
        el, depth, rx, ry: rx * rnd(0.55, 0.75), a0: (i / ITEMS.length) * Math.PI * 2 + rnd(-0.25, 0.25),
        speed: rnd(0.05, 0.09), bob: rnd(3, 8), bobS: rnd(0.6, 1.3), ph: rnd(0, 6.28),
        rot: type === "avatar" || type === "coin" ? 0 : rnd(-14, 14),
      };
    });
    const stars: Star[] = [...field.querySelectorAll<HTMLElement>(".orbit-star")].map((el) => {
      el.classList.add(STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)] as string);
      return { el, a0: rnd(0, Math.PI * 2), r: rnd(25, 210), k: rnd(0.6, 0.8), sp: rnd(0.015, 0.04), base: rnd(0.12, 0.5), tw: rnd(0.8, 2.2), ph: rnd(0, 6.28), size: rnd(0.6, 1.3) };
    });

    let raf = 0;
    let last = performance.now();
    const s = state.current;
    const amp = reduce ? 0 : 1;

    function frame(now: number) {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      if (!s.drag) {
        s.vx += (-logoSpring.stiffness * s.x - logoSpring.damping * s.vx) * dt;
        s.vy += (-logoSpring.stiffness * s.y - logoSpring.damping * s.vy) * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }
      s.hold += ((s.drag ? 1 : 0) - s.hold) * Math.min(1, dt * 12);

      const fy = Math.sin((t * 2 * Math.PI) / 4.5) * 6 * amp;
      const fr = Math.sin((t * 2 * Math.PI) / 5.3 + 1) * 1.5 * amp;
      const W = s.warpOn ? easeInCubic(clamp((now - s.warpT0) / durations.warp, 0, 1)) : 0;
      const fadeEnd = 1 - clamp((W - 0.55) / 0.45, 0, 1);

      if (logo.current) {
        logo.current.style.transform = `translate3d(${s.x}px,${s.y + fy}px,0) rotateX(${-(s.y / RUBBER_BAND) * 12}deg) rotateY(${(s.x / RUBBER_BAND) * 12}deg) rotateZ(${fr}deg) scale(${(1 + 0.06 * s.hold) * (1 + W * 16)})`;
        logo.current.style.opacity = (1 - clamp((W - 0.15) / 0.45, 0, 1)).toFixed(3);
      }
      if (lights.current) {
        lights.current.style.transform = `translate3d(${-s.x * 0.5}px,${-s.y * 0.5}px,0) scale(${1 + W * 0.9})`;
      }

      const since = now - s.introT;
      bodies.forEach((o, i) => {
        const p = easeOutCubic(clamp((since - staggers.orbit.start - i * staggers.orbit.step) / 950, 0, 1));
        const a = o.a0 + (reduce ? 0 : t * o.speed);
        const r = (1 + (1 - p) * 0.9) * (1 + W * 7 * (0.5 + o.depth));
        const par = 0.25 + o.depth * 1.25;
        const x = Math.cos(a) * o.rx * r + s.x * par;
        const y = Math.sin(a) * o.ry * r + Math.sin(t * o.bobS + o.ph) * o.bob * amp + (s.y + fy * 0.5) * par;
        const sc = (0.5 + 0.5 * o.depth) * (0.6 + 0.4 * p) * (1 + W * 3.5 * o.depth);
        o.el.style.transform = `translate3d(${x}px,${y}px,0) rotate(${o.rot + Math.sin(t * 0.5 + o.ph) * 4 * amp}deg) scale(${sc})`;
        o.el.style.opacity = (p * (0.45 + 0.55 * o.depth) * fadeEnd).toFixed(3);
      });

      const sp = easeOutCubic(clamp((since - 700) / 1400, 0, 1));
      stars.forEach((star) => {
        const a = star.a0 + (reduce ? 0 : t * star.sp);
        const r = star.r * (1 + W * 9);
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r * star.k;
        const ang = Math.atan2(y, x);
        const twinkle = reduce ? 1 : 0.7 + 0.3 * Math.sin(t * star.tw + star.ph);
        const op = (star.base * twinkle + W * (1 - star.base)) * sp * fadeEnd;
        star.el.style.transform = `translate3d(${x}px,${y}px,0) rotate(${ang}rad) scale(${(1 + W * 22) * star.size},${star.size})`;
        star.el.style.opacity = op.toFixed(3);
      });
      raf = requestAnimationFrame(frame);
    }

    // The loop stops while the tab is hidden and starts again when it comes back.
    function onVisibility() {
      cancelAnimationFrame(raf);
      if (!document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    }
    raf = requestAnimationFrame(frame);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reduce]);

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    const s = state.current;
    s.drag = true;
    s.bx = s.x;
    s.by = s.y;
    s.sx = event.clientX;
    s.sy = event.clientY;
    s.lt = performance.now();
    s.vx = s.vy = 0;
    event.currentTarget.setPointerCapture(event.pointerId);
    haptic(haptics.touch);
  }
  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const s = state.current;
    if (!s.drag) return;
    const rx = s.bx + (event.clientX - s.sx);
    const ry = s.by + (event.clientY - s.sy);
    const d = Math.hypot(rx, ry);
    const f = d ? (RUBBER_BAND * Math.tanh(d / RUBBER_BAND)) / d : 0;
    const nx = rx * f;
    const ny = ry * f;
    const now = performance.now();
    const dt = Math.max(8, now - s.lt) / 1000;
    s.vx = (nx - s.x) / dt;
    s.vy = (ny - s.y) / dt;
    s.x = nx;
    s.y = ny;
    s.lt = now;
  }
  function onPointerUp() {
    const s = state.current;
    if (!s.drag) return;
    s.drag = false;
    haptic(haptics.release);
  }

  return (
    <div className={cn("orbit-screen", splashing && "orbit-splashing", warping && "orbit-warping")}>
      <div aria-hidden className={"orbit-page-glow"} />
      <BackgroundLights ref={lights} />
      <div aria-hidden className={"orbit-hero"}>
        <div ref={orbit} className={"orbit"}>
          {ITEMS.map(([type, letter, hue], index) => (
            <OrbitItem key={index} type={type} letter={letter} hue={hue} />
          ))}
          {Array.from({ length: STAR_COUNT }, (_, index) => (
            <i key={`star-${index}`} className={"orbit-star"} />
          ))}
        </div>
        <div className={cn("orbit-logo-base", splashing && "orbit-center")}>
          <div ref={logo} className={"orbit-logo"} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
            <span className={cn("orbit-dia", "orbit-dia-mint")} />
            <span className={cn("orbit-dia", "orbit-dia-grad")} />
            <span className={"orbit-g"}>G</span>
          </div>
        </div>
      </div>
      <div className={"orbit-bottom"}>
        <div className={"orbit-bottom-inner"}>
          <OrbitControlContext.Provider value={control}>
            <LoginIntroContext.Provider value={entered}>{children}</LoginIntroContext.Provider>
          </OrbitControlContext.Provider>
        </div>
      </div>
      <div aria-hidden className={cn("orbit-flash", flashing && "orbit-flash-go")} />
      <div aria-hidden className={cn("orbit-splash", !splashing && "orbit-gone")} />
    </div>
  );
}
