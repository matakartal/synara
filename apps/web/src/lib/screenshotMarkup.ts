// FILE: screenshotMarkup.ts
// Purpose: Pure drawing model for marking up a browser screenshot before it is attached.
// Layer: Web lib (no React, no DOM beyond a 2D canvas context).
//
// Marks are stored in image pixel coordinates, so the on-screen preview can be
// any size while the exported PNG keeps the screenshot's full resolution.

export type MarkupTool = "pen" | "arrow" | "rect";

export interface MarkupPoint {
  readonly x: number;
  readonly y: number;
}

export interface MarkupMark {
  readonly tool: MarkupTool;
  readonly color: string;
  /** Pen: every sampled point. Arrow and rectangle: start and current end. */
  readonly points: readonly MarkupPoint[];
}

/** High-contrast colors that read on both light and dark pages. */
export const MARKUP_COLORS = ["#ef4444", "#facc15", "#3b82f6"] as const;

/** Stroke width in image pixels: thin on small captures, still visible on Retina ones. */
export function markupStrokeWidth(imageWidth: number): number {
  return Math.max(3, Math.round(imageWidth / 400));
}

/**
 * Map a pointer position on the displayed image to image pixels, clamped to
 * the image so a drag that leaves the preview still ends on its edge.
 */
export function toImagePoint(
  clientX: number,
  clientY: number,
  displayed: {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
  },
  image: { readonly width: number; readonly height: number },
): MarkupPoint {
  if (displayed.width <= 0 || displayed.height <= 0) return { x: 0, y: 0 };
  const x = ((clientX - displayed.left) / displayed.width) * image.width;
  const y = ((clientY - displayed.top) / displayed.height) * image.height;
  return {
    x: Math.min(Math.max(x, 0), image.width),
    y: Math.min(Math.max(y, 0), image.height),
  };
}

/** The two barb ends of an arrow head at `to`, pointing away from `from`. */
export function arrowHeadPoints(
  from: MarkupPoint,
  to: MarkupPoint,
  size: number,
): readonly [MarkupPoint, MarkupPoint] {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const spread = Math.PI / 7;
  return [
    { x: to.x - size * Math.cos(angle - spread), y: to.y - size * Math.sin(angle - spread) },
    { x: to.x - size * Math.cos(angle + spread), y: to.y - size * Math.sin(angle + spread) },
  ];
}

/** A mark worth keeping: a click without movement draws nothing. */
export function isMeaningfulMark(mark: MarkupMark, minLength: number): boolean {
  const first = mark.points[0];
  const last = mark.points.at(-1);
  if (!first || !last) return false;
  if (mark.tool === "pen") return mark.points.length > 1;
  return Math.hypot(last.x - first.x, last.y - first.y) >= minLength;
}

/** Paint the marks onto a context already holding the screenshot. */
export function drawMarks(
  context: CanvasRenderingContext2D,
  marks: readonly MarkupMark[],
  strokeWidth: number,
): void {
  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = strokeWidth;
  for (const mark of marks) {
    const first = mark.points[0];
    const last = mark.points.at(-1);
    if (!first || !last) continue;
    context.strokeStyle = mark.color;
    context.beginPath();
    switch (mark.tool) {
      case "pen":
        context.moveTo(first.x, first.y);
        for (const point of mark.points.slice(1)) context.lineTo(point.x, point.y);
        break;
      case "rect":
        context.rect(
          Math.min(first.x, last.x),
          Math.min(first.y, last.y),
          Math.abs(last.x - first.x),
          Math.abs(last.y - first.y),
        );
        break;
      case "arrow": {
        const [left, right] = arrowHeadPoints(first, last, strokeWidth * 5);
        context.moveTo(first.x, first.y);
        context.lineTo(last.x, last.y);
        context.moveTo(left.x, left.y);
        context.lineTo(last.x, last.y);
        context.lineTo(right.x, right.y);
        break;
      }
    }
    context.stroke();
  }
  context.restore();
}
