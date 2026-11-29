import { describe, expect, it } from "vitest";

import {
  arrowHeadPoints,
  isMeaningfulMark,
  markupStrokeWidth,
  toImagePoint,
} from "./screenshotMarkup";

describe("toImagePoint", () => {
  const displayed = { left: 100, top: 50, width: 400, height: 200 };
  const image = { width: 1600, height: 800 };

  it("scales a pointer position on the preview to image pixels", () => {
    expect(toImagePoint(300, 150, displayed, image)).toEqual({ x: 800, y: 400 });
  });

  it("clamps a drag that leaves the preview to the image edge", () => {
    expect(toImagePoint(0, 1_000, displayed, image)).toEqual({ x: 0, y: 800 });
  });

  it("returns the origin for an unlaid-out preview instead of dividing by zero", () => {
    expect(toImagePoint(10, 10, { left: 0, top: 0, width: 0, height: 0 }, image)).toEqual({
      x: 0,
      y: 0,
    });
  });
});

describe("arrowHeadPoints", () => {
  it("puts both barbs behind the tip, mirrored across the shaft", () => {
    const [left, right] = arrowHeadPoints({ x: 0, y: 0 }, { x: 100, y: 0 }, 20);
    expect(left.x).toBeLessThan(100);
    expect(right.x).toBeLessThan(100);
    expect(left.y).toBeCloseTo(-right.y);
  });
});

describe("isMeaningfulMark", () => {
  it("drops a click that did not move", () => {
    expect(isMeaningfulMark({ tool: "pen", color: "red", points: [{ x: 1, y: 1 }] }, 4)).toBe(
      false,
    );
    expect(
      isMeaningfulMark(
        {
          tool: "rect",
          color: "red",
          points: [
            { x: 1, y: 1 },
            { x: 2, y: 2 },
          ],
        },
        4,
      ),
    ).toBe(false);
  });

  it("keeps a real stroke", () => {
    expect(
      isMeaningfulMark(
        {
          tool: "arrow",
          color: "red",
          points: [
            { x: 0, y: 0 },
            { x: 30, y: 40 },
          ],
        },
        4,
      ),
    ).toBe(true);
  });
});

describe("markupStrokeWidth", () => {
  it("never goes below a visible width and grows with the capture", () => {
    expect(markupStrokeWidth(320)).toBe(3);
    expect(markupStrokeWidth(2_400)).toBe(6);
  });
});
