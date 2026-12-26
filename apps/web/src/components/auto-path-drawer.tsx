"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";
import {
  appendPoint,
  canStartStroke,
  PATH_COLORS,
  PATH_HEIGHT as height,
  PATH_WIDTH as width,
  START_OPACITY as startOpacity,
  strokesToSvg,
  svgToStrokes,
  type Point,
  type Stroke,
} from "@wildcard/shared/src/auto-path";

function transparentColor(hex: string, opacity: number) {
  const value = hex.slice(1);
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return `rgb(${red} ${green} ${blue} / ${opacity})`;
}

export function AutoPathDrawer({
  fieldArt,
  value,
  onChange,
}: {
  fieldArt: { file: string };
  value: string;
  onChange: (svg: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const strokesRef = useRef<Stroke[]>([]);
  const [color, setColor] = useState<string>(PATH_COLORS[0].value);
  const [expanded, setExpanded] = useState(false);
  const drawing = useRef(false);

  useEffect(() => {
    if (!expanded) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [expanded]);

  // A reopened draft brings its saved drawing with it, so new lines add to it instead of replacing it.
  const sent = useRef("");
  useEffect(() => {
    if (value === sent.current) return;
    sent.current = value;
    strokesRef.current = svgToStrokes(value);
    setStrokes(strokesRef.current);
  }, [value]);

  function save(next: Stroke[]) {
    sent.current = strokesToSvg(next);
    onChange(sent.current);
  }

  function replaceStrokes(next: Stroke[], persist = false) {
    strokesRef.current = next;
    setStrokes(next);
    if (persist) save(next);
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.clearRect(0, 0, width, height);
    context.lineCap = "round";
    context.lineJoin = "round";
    context.lineWidth = 7;
    strokes.forEach((stroke) => {
      if (stroke.points.length < 2) return;
      const start = stroke.points[0],
        end = stroke.points.at(-1)!;
      const gradient = context.createLinearGradient(start.x, start.y, end.x, end.y);
      gradient.addColorStop(0, transparentColor(stroke.color, startOpacity));
      gradient.addColorStop(1, transparentColor(stroke.color, 1));
      context.strokeStyle = gradient;
      context.beginPath();
      stroke.points.forEach((point, index) =>
        index ? context.lineTo(point.x, point.y) : context.moveTo(point.x, point.y),
      );
      context.stroke();
    });
  }, [strokes]);

  function point(event: PointerEvent<HTMLCanvasElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * width,
      y: ((event.clientY - rect.top) / rect.height) * height,
    };
  }
  function begin(event: PointerEvent<HTMLCanvasElement>) {
    // A thumb scrolling down the form must not draw. On touch, a tap opens the full-screen view to draw in.
    if (event.pointerType === "touch" && !expanded) return;
    if (!canStartStroke(strokesRef.current)) return;
    event.preventDefault();
    drawing.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    replaceStrokes([...strokesRef.current, { color, points: [point(event)] }]);
  }
  function openOnTap(event: MouseEvent<HTMLCanvasElement>) {
    if ((event.nativeEvent as globalThis.PointerEvent).pointerType === "touch") setExpanded(true);
  }
  function move(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    event.preventDefault();
    const next = appendPoint(strokesRef.current, point(event));
    if (next !== strokesRef.current) replaceStrokes(next);
  }
  function end(event?: PointerEvent<HTMLCanvasElement>) {
    event?.preventDefault();
    if (!drawing.current) return;
    drawing.current = false;
    save(strokesRef.current);
  }
  function undo() {
    drawing.current = false;
    replaceStrokes(strokesRef.current.slice(0, -1), true);
  }
  function clear() {
    drawing.current = false;
    replaceStrokes([], true);
  }

  return (
    <div
      className={`auto-path-drawer${expanded ? " is-expanded" : ""}`}
      role={expanded ? "dialog" : undefined}
      aria-modal={expanded || undefined}
      aria-label={expanded ? "Expanded autonomous path drawing" : undefined}
    >
      <div className="auto-path-tools">
        <div className="auto-path-colors" aria-label="Drawing colors">
          {PATH_COLORS.map(({ value: item, name }) => (
            <button
              key={item}
              type="button"
              aria-label={`Use ${name} pen`}
              aria-pressed={color === item}
              className={color === item ? "active" : ""}
              style={{ "--pen": item } as CSSProperties}
              onClick={() => setColor(item)}
            >
              <span aria-hidden="true" />
              <small>{name}</small>
            </button>
          ))}
        </div>
        <div className="auto-path-actions">
          <button type="button" className="button secondary" onClick={undo} disabled={!strokes.length}>
            Undo stroke
          </button>
          <button type="button" className="button secondary" onClick={clear} disabled={!strokes.length}>
            Clear all
          </button>
          <button
            type="button"
            className="button secondary auto-path-expand"
            aria-expanded={expanded}
            onClick={() => setExpanded((current) => !current)}
          >
            {expanded ? "Done" : "Expand drawing"}
          </button>
        </div>
      </div>
      {!expanded && <p className="auto-path-hint">Tap the field to draw</p>}
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        draggable={false}
        className="auto-path-canvas"
        style={{ backgroundImage: `url("/${fieldArt.file}")` }}
        aria-label="Draw autonomous routes over the field"
        onContextMenu={(event) => event.preventDefault()}
        onClick={openOnTap}
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      />
    </div>
  );
}
