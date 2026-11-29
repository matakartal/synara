import "../index.css";

import { page } from "vitest/browser";
import { expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";

import { ScreenshotMarkupDialog } from "./ScreenshotMarkupDialog";

async function whitePng(width: number, height: number): Promise<Uint8Array> {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  const blob = await canvas.convertToBlob({ type: "image/png" });
  return new Uint8Array(await blob.arrayBuffer());
}

async function pixelAt(file: File, x: number, y: number): Promise<readonly number[]> {
  const bitmap = await createImageBitmap(file);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext("2d")!;
  context.drawImage(bitmap, 0, 0);
  return [...context.getImageData(x, y, 1, 1).data];
}

function drag(target: HTMLElement, from: [number, number], to: [number, number]) {
  const rect = target.getBoundingClientRect();
  const at = ([fx, fy]: [number, number]) => ({
    clientX: rect.left + rect.width * fx,
    clientY: rect.top + rect.height * fy,
  });
  const base = { bubbles: true, pointerId: 1, button: 0, isPrimary: true };
  target.dispatchEvent(new PointerEvent("pointerdown", { ...base, ...at(from) }));
  for (let step = 1; step <= 8; step += 1) {
    const t = step / 8;
    target.dispatchEvent(
      new PointerEvent("pointermove", {
        ...base,
        ...at([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]),
      }),
    );
  }
  target.dispatchEvent(new PointerEvent("pointerup", { ...base, ...at(to) }));
}

it("draws a pen stroke onto the screenshot and attaches the flattened PNG", async () => {
  const bytes = await whitePng(800, 400);
  const onAttach = vi.fn<(file: File) => void>();
  const screen = await render(
    <ScreenshotMarkupDialog
      screenshot={{ name: "page.png", bytes }}
      onCancel={() => undefined}
      onAttach={onAttach}
    />,
  );
  try {
    const canvas = page.getByRole("img", { name: "Screenshot being marked up" });
    await expect.element(canvas).toBeVisible();
    await expect.poll(() => (canvas.element() as HTMLCanvasElement).width).toBe(800);

    drag(canvas.element() as HTMLElement, [0.1, 0.5], [0.9, 0.5]);
    await expect.element(page.getByRole("button", { name: "Undo" })).toBeEnabled();

    await page.getByRole("button", { name: "Attach" }).click();
    await expect.poll(() => onAttach.mock.calls.length).toBe(1);

    const file = onAttach.mock.calls[0]![0];
    expect(file.name).toBe("page.png");
    expect(file.type).toBe("image/png");
    // The default red pen crossed the middle; the corner stays untouched.
    const [red, green, blue] = await pixelAt(file, 400, 200);
    expect(red).toBeGreaterThan(200);
    expect(green).toBeLessThan(120);
    expect(blue).toBeLessThan(120);
    expect(await pixelAt(file, 5, 5)).toEqual([255, 255, 255, 255]);
  } finally {
    await screen.unmount();
  }
});

it("undo removes the last mark", async () => {
  const bytes = await whitePng(400, 200);
  const screen = await render(
    <ScreenshotMarkupDialog
      screenshot={{ name: "page.png", bytes }}
      onCancel={() => undefined}
      onAttach={() => undefined}
    />,
  );
  try {
    const canvas = page.getByRole("img", { name: "Screenshot being marked up" });
    await expect.poll(() => (canvas.element() as HTMLCanvasElement).width).toBe(400);
    await page.getByRole("button", { name: "Rectangle" }).click();
    drag(canvas.element() as HTMLElement, [0.2, 0.2], [0.8, 0.8]);
    const undo = page.getByRole("button", { name: "Undo" });
    await expect.element(undo).toBeEnabled();
    await undo.click();
    await expect.element(undo).toBeDisabled();
  } finally {
    await screen.unmount();
  }
});
