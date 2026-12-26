"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";

type Point = { x: number; y: number };
type Stroke = { color: string; points: Point[] };
const colors = ["#ef4444", "#2563eb", "#22c55e", "#111827"];
const colorNames: Record<string, string> = {
  "#ef4444": "Red",
  "#2563eb": "Blue",
  "#22c55e": "Green",
  "#111827": "Black",
};
const width = 1380;
const height = 674;
const maxStrokes = 12;
const maxPointsPerStroke = 600;
const minPointDistance = 5;
const startOpacity = 0.4;

function transparentColor(hex: string, opacity: number) {
  const value = hex.slice(1);
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return `rgb(${red} ${green} ${blue} / ${opacity})`;
}

function svgFor(strokes: Stroke[]) {
  const drawableStrokes = strokes.filter((stroke) => stroke.points.length > 1);
  const gradients = drawableStrokes
    .map((stroke, index) => {
      const start = stroke.points[0],
        end = stroke.points.at(-1)!;
      return `<linearGradient id="route-${index}" gradientUnits="userSpaceOnUse" x1="${start.x.toFixed(1)}" y1="${start.y.toFixed(1)}" x2="${end.x.toFixed(1)}" y2="${end.y.toFixed(1)}"><stop offset="0" stop-color="${stroke.color}" stop-opacity="${startOpacity}"/><stop offset="1" stop-color="${stroke.color}" stop-opacity="1"/></linearGradient>`;
    })
    .join("");
  const paths = drawableStrokes
    .map(
      (stroke, index) =>
        `<path d="M ${stroke.points.map((point) => `${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" L ")}" fill="none" stroke="url(#route-${index})" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
    )
    .join("");
  return paths
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><defs>${gradients}</defs>${paths}</svg>`
    : "";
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
  const [color, setColor] = useState(colors[0]);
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

  function replaceStrokes(next: Stroke[], persist = false) {
    strokesRef.current = next;
    setStrokes(next);
    if (persist) onChange(svgFor(next));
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
    if (strokesRef.current.length >= maxStrokes) return;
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
    const next = point(event);
    const current = strokesRef.current;
    const stroke = current.at(-1);
    const previous = stroke?.points.at(-1);
    if (
      !stroke ||
      !previous ||
      stroke.points.length >= maxPointsPerStroke ||
      Math.hypot(next.x - previous.x, next.y - previous.y) < minPointDistance
    )
      return;
    replaceStrokes([...current.slice(0, -1), { ...stroke, points: [...stroke.points, next] }]);
  }
  function end(event?: PointerEvent<HTMLCanvasElement>) {
    event?.preventDefault();
    if (!drawing.current) return;
    drawing.current = false;
    onChange(svgFor(strokesRef.current));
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
          {colors.map((item) => (
            <button
              key={item}
              type="button"
              aria-label={`Use ${colorNames[item]} pen`}
              aria-pressed={color === item}
              className={color === item ? "active" : ""}
              style={{ "--pen": item } as CSSProperties}
              onClick={() => setColor(item)}
            >
              <span aria-hidden="true" />
              <small>{colorNames[item]}</small>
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
