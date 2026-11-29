// FILE: ScreenshotMarkupDialog.tsx
// Purpose: Draw pen strokes, arrows and rectangles on a captured screenshot before attaching it.
// Layer: Web component (renderer only).
// Depends on: the shared Dialog, Toggle and IconButton primitives and lib/screenshotMarkup.
//
// The screenshot is painted onto a canvas at its full resolution and the marks
// are redrawn on top after every change. Attaching flattens both into one PNG.

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";

import { ArrowUpRightIcon, PencilIcon, RectangleIcon, Trash2, Undo2Icon } from "~/lib/icons";
import {
  drawMarks,
  isMeaningfulMark,
  MARKUP_COLORS,
  markupStrokeWidth,
  toImagePoint,
  type MarkupMark,
  type MarkupTool,
} from "~/lib/screenshotMarkup";
import { cn } from "~/lib/utils";
import { Button } from "./ui/button";
import { Dialog, DialogFooter, DialogHeader, DialogPopup, DialogTitle } from "./ui/dialog";
import { IconButton } from "./ui/icon-button";
import { Toggle } from "./ui/toggle";

const TOOLS = [
  { tool: "pen", icon: PencilIcon, label: "computer:markup_toolPen" },
  { tool: "arrow", icon: ArrowUpRightIcon, label: "computer:markup_toolArrow" },
  { tool: "rect", icon: RectangleIcon, label: "computer:markup_toolRectangle" },
] as const satisfies ReadonlyArray<{ tool: MarkupTool; icon: unknown; label: string }>;

const COLOR_LABELS = [
  "computer:markup_colorRed",
  "computer:markup_colorYellow",
  "computer:markup_colorBlue",
] as const;

export interface ScreenshotMarkupDialogProps {
  /** The PNG to mark up; null closes the dialog. */
  readonly screenshot: { readonly name: string; readonly bytes: Uint8Array } | null;
  readonly onCancel: () => void;
  readonly onAttach: (file: File) => void;
}

export function ScreenshotMarkupDialog({
  screenshot,
  onCancel,
  onAttach,
}: ScreenshotMarkupDialogProps) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [marks, setMarks] = useState<readonly MarkupMark[]>([]);
  // The in-progress mark lives in a ref: pointer events arrive faster than
  // React re-renders, and a handler reading state would drop points.
  const draftRef = useRef<MarkupMark | null>(null);
  const [draft, setDraftState] = useState<MarkupMark | null>(null);
  const setDraft = useCallback((next: MarkupMark | null) => {
    draftRef.current = next;
    setDraftState(next);
  }, []);
  const [tool, setTool] = useState<MarkupTool>("pen");
  const [color, setColor] = useState<string>(MARKUP_COLORS[0]);
  const [attaching, setAttaching] = useState(false);

  useEffect(() => {
    setMarks([]);
    draftRef.current = null;
    setDraftState(null);
    setImage(null);
    setAttaching(false);
    if (!screenshot) return;
    const url = URL.createObjectURL(
      new Blob([new Uint8Array(screenshot.bytes)], { type: "image/png" }),
    );
    const next = new Image();
    let cancelled = false;
    next.addEventListener("load", () => {
      if (!cancelled) setImage(next);
    });
    next.src = url;
    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [screenshot]);

  const strokeWidth = image ? markupStrokeWidth(image.naturalWidth) : 3;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !image) return;
    if (canvas.width !== image.naturalWidth) canvas.width = image.naturalWidth;
    if (canvas.height !== image.naturalHeight) canvas.height = image.naturalHeight;
    context.drawImage(image, 0, 0);
    drawMarks(context, draft ? [...marks, draft] : marks, strokeWidth);
  }, [image, marks, draft, strokeWidth]);

  const pointAt = useCallback((event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    return toImagePoint(event.clientX, event.clientY, canvas.getBoundingClientRect(), {
      width: canvas.width,
      height: canvas.height,
    });
  }, []);

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!image || event.button !== 0) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // A pointer the browser no longer tracks cannot be captured; drawing
      // still works while it stays over the canvas.
    }
    const point = pointAt(event);
    setDraft({ tool, color, points: [point, point] });
  };

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const draft = draftRef.current;
    if (!draft) return;
    const point = pointAt(event);
    setDraft(
      draft.tool === "pen"
        ? { ...draft, points: [...draft.points, point] }
        : { ...draft, points: [draft.points[0]!, point] },
    );
  };

  const finishDraft = () => {
    const draft = draftRef.current;
    if (!draft) return;
    const kept = draft.tool === "pen" ? { ...draft, points: draft.points.slice(1) } : draft;
    if (isMeaningfulMark(kept, strokeWidth * 2)) setMarks((current) => [...current, kept]);
    setDraft(null);
  };

  const attach = () => {
    const canvas = canvasRef.current;
    if (!canvas || !screenshot || attaching) return;
    setAttaching(true);
    canvas.toBlob((blob) => {
      if (!blob) {
        setAttaching(false);
        return;
      }
      onAttach(new File([blob], screenshot.name, { type: "image/png" }));
    }, "image/png");
  };

  return (
    <Dialog
      open={screenshot !== null}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <DialogPopup className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>{t("computer:markup_title")}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-1 px-4 pb-2">
          {TOOLS.map(({ tool: value, icon: Icon, label }) => (
            <Toggle
              key={value}
              size="sm"
              pressed={tool === value}
              aria-label={t(label)}
              title={t(label)}
              onPressedChange={() => setTool(value)}
            >
              <Icon />
            </Toggle>
          ))}
          <span className="mx-1 h-4 w-px bg-border" aria-hidden />
          {MARKUP_COLORS.map((value, index) => (
            <Toggle
              key={value}
              size="sm"
              pressed={color === value}
              aria-label={t(COLOR_LABELS[index]!)}
              title={t(COLOR_LABELS[index]!)}
              onPressedChange={() => setColor(value)}
            >
              <span className="size-3 rounded-full" style={{ backgroundColor: value }} />
            </Toggle>
          ))}
          <span className="mx-1 h-4 w-px bg-border" aria-hidden />
          <IconButton
            variant="ghost"
            size="icon-sm"
            label={t("computer:markup_undo")}
            disabled={marks.length === 0}
            onClick={() => setMarks((current) => current.slice(0, -1))}
          >
            <Undo2Icon />
          </IconButton>
          <IconButton
            variant="ghost"
            size="icon-sm"
            label={t("computer:markup_clear")}
            disabled={marks.length === 0}
            onClick={() => setMarks([])}
          >
            <Trash2 />
          </IconButton>
        </div>
        <div className="flex min-h-0 justify-center px-4">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={t("computer:markup_imageAlt")}
            className={cn(
              "max-h-[65vh] max-w-full touch-none rounded-md border border-border object-contain",
              image ? "cursor-crosshair" : "invisible",
            )}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={finishDraft}
            onPointerCancel={() => setDraft(null)}
          />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel}>
            {t("common:form_cancel")}
          </Button>
          <Button disabled={!image || attaching} onClick={attach}>
            {t("computer:markup_attach")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
