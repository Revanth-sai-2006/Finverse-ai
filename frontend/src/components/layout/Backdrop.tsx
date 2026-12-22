/** Quiet canvas: flat background with a faint ledger grid fading out from the top. No moving colour fields. */
export function Backdrop({ intensity = "full" }: { intensity?: "full" | "soft" }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-canvas">
      {intensity === "full" && <div className="hairline-grid absolute inset-0 [mask-image:radial-gradient(ellipse_80%_50%_at_50%_0%,black_0%,transparent_70%)]" />}
    </div>
  );
}
