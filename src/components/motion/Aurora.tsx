import { cn } from "@/lib/utils";
import "./Aurora.css";

/**
 * The aurora that rises while something is processed: four spots in screen blend. `tone` turns it to the
 * attention or the error colors; `compact` is the smaller one for an upload in a page.
 */
export function ProcessingAurora({ shown, tone = "default", className }: { shown: boolean; tone?: "default" | "attention" | "error"; className?: string }) {
  return (
    <div aria-hidden className={cn("aurora", shown && "aurora-on", tone !== "default" && `aurora-${tone}`, className)}>
      <i className="aurora-b1" />
      <i className="aurora-b2" />
      <i className="aurora-b3" />
      <i className="aurora-b4" />
      <div className="aurora-layer aurora-attention-layer">
        <i />
        <i />
      </div>
      <div className="aurora-layer aurora-error-layer">
        <i />
        <i />
      </div>
    </div>
  );
}

/** The light that runs around the edge of the screen when something works out. */
export function GlowEdge({ shown }: { shown: boolean }) {
  return (
    <div aria-hidden className={cn("glow-edge", shown && "glow-edge-on")}>
      <div className="glow-edge-glow" />
      <div className="glow-edge-line" />
    </div>
  );
}
