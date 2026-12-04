"use client";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { Copy, Trash2, Minus, Plus, Scan, Settings2 } from "lucide-react";
import type { Point } from "../services/visual-flow";
import css from "./visual-editor.module.css";
export type CanvasNode = {
  id: string;
  point: Point;
  title: string;
  kind: string;
  tone: string;
  rows: {
    id: string;
    label: string;
    targets: string[];
    fixed?: boolean;
    editable?: boolean;
  }[];
  extra?: ReactNode;
};
type Props = {
  nodes: CanvasNode[];
  disabled: boolean;
  onMove: (id: string, p: Point) => void;
  onTitle: (key: string, title: string) => void;
  onLabel: (key: string, port: string, label: string) => void;
  onConnect: (id: string, port: string, to: string | null) => void;
  onEdit: (id: string, port?: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onAdd: (kind: string, at: Point) => void;
};
const width = 224;
function curve(a: Point, b: Point) {
  const bend = Math.max(42, Math.abs(b.x - a.x) * 0.4);
  return (
    "M " +
    a.x +
    " " +
    a.y +
    " C " +
    (a.x + bend) +
    " " +
    a.y +
    " " +
    (b.x - bend) +
    " " +
    b.y +
    " " +
    b.x +
    " " +
    b.y
  );
}
type Gesture = {
  type: "move" | "wire" | "pan";
  key: string;
  port: string;
  start: Point;
  origin: Point;
  pointer: Point;
  current: Point;
};
export function FlowCanvas({
  nodes,
  disabled,
  onMove,
  onTitle,
  onLabel,
  onConnect,
  onEdit,
  onDuplicate,
  onDelete,
  onAdd,
}: Props) {
  const surface = useRef<HTMLDivElement>(null),
    camera = useRef({ x: 24, y: 50, z: 1 }),
    gesture = useRef<Gesture | null>(null),
    space = useRef(false),
    frame = useRef(0);
  const [, render] = useState(0);
  const redraw = () => render((n) => n + 1);
  function fit(initial = false) {
    const rect = surface.current?.getBoundingClientRect();
    if (!rect || !nodes.length) return;
    const x = Math.min(...nodes.map((n) => n.point.x)),
      y = Math.min(...nodes.map((n) => n.point.y)),
      right = Math.max(...nodes.map((n) => n.point.x + width)),
      bottom = Math.max(
        ...nodes.map((n) => n.point.y + 120 + n.rows.length * 32),
      );
    const fittedZoom = Math.min(
      1.15,
      (rect.width - 45) / (right - x),
      (rect.height - 70) / (bottom - y),
    );
    if (initial && fittedZoom < 0.9) {
      const first = nodes[0].point;
      camera.current = { x: 30 - first.x, y: 48 - first.y, z: 1 };
      redraw();
      return;
    }
    const z = Math.max(0.01, fittedZoom);
    camera.current = {
      x: (rect.width - (right + x) * z) / 2,
      y: (rect.height - (bottom + y) * z) / 2,
      z,
    };
    redraw();
  }
  const fitRef = useRef(fit);
  useLayoutEffect(() => {
    fitRef.current = fit;
  });
  const hasNodes = nodes.length > 0;
  useLayoutEffect(() => {
    if (hasNodes) fitRef.current(true);
  }, [hasNodes]);
  const previousNodes = useRef(new Set(nodes.map((n) => n.id)));
  useLayoutEffect(() => {
    const added = nodes.find((n) => !previousNodes.current.has(n.id));
    previousNodes.current = new Set(nodes.map((n) => n.id));
    if (!added || !surface.current) return;
    const rect = surface.current.getBoundingClientRect(),
      c = camera.current;
    const left = c.x + added.point.x * c.z,
      top = c.y + added.point.y * c.z;
    const height = 95 + added.rows.length * 32;
    if (
      left < 0 ||
      top < 0 ||
      left + width * c.z > rect.width ||
      top + height * c.z > rect.height
    ) {
      c.x = (rect.width - width * c.z) / 2 - added.point.x * c.z;
      c.y = (rect.height - height * c.z) / 2 - added.point.y * c.z;
      redraw();
    }
  }, [nodes]);
  useEffect(() => {
    const up = () => {
      space.current = false;
      surface.current?.classList.remove(css.grab);
    };
    const key = (e: KeyboardEvent) => {
      if (e.code === "Space") up();
    };
    window.addEventListener("keyup", key);
    window.addEventListener("blur", up);
    return () => {
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", up);
      cancelAnimationFrame(frame.current);
    };
  }, []);
  function world(p: Point) {
    const r = surface.current!.getBoundingClientRect(),
      c = camera.current;
    return { x: (p.x - r.left - c.x) / c.z, y: (p.y - r.top - c.y) / c.z };
  }
  function zoom(f: number, at?: Point) {
    const r = surface.current!.getBoundingClientRect(),
      p = at ?? { x: r.left + r.width / 2, y: r.top + r.height / 2 },
      w = world(p),
      z = Math.max(0.08, Math.min(2.5, camera.current.z * f));
    camera.current = { x: p.x - r.left - w.x * z, y: p.y - r.top - w.y * z, z };
    redraw();
  }
  const zoomRef = useRef(zoom);
  useLayoutEffect(() => {
    zoomRef.current = zoom;
  });
  useEffect(() => {
    const el = surface.current!;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        zoomRef.current(Math.exp(-e.deltaY * 0.002), {
          x: e.clientX,
          y: e.clientY,
        });
        return;
      }
      camera.current.x -= e.shiftKey ? e.deltaY : e.deltaX;
      camera.current.y -= e.shiftKey ? 0 : e.deltaY;
      redraw();
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  function update() {
    const g = gesture.current;
    if (!g) return;
    const p = world(g.pointer);
    g.current = {
      x: g.origin.x + p.x - g.start.x,
      y: g.origin.y + p.y - g.start.y,
    };
  }
  function begin(
    e: ReactPointerEvent,
    type: Gesture["type"],
    key = "",
    port = "",
    origin = { x: 0, y: 0 },
  ) {
    if (
      gesture.current ||
      (type !== "pan" && disabled) ||
      (e.button !== 0 && e.button !== 1)
    )
      return;
    e.stopPropagation();
    e.preventDefault();
    const p = { x: e.clientX, y: e.clientY };
    gesture.current = {
      type,
      key,
      port,
      start: type === "pan" ? p : world(p),
      origin,
      pointer: p,
      current: origin,
    };
    surface.current!.focus({ preventScroll: true });
    surface.current!.setPointerCapture(e.pointerId);
    let last = performance.now();
    function edgePan(now: number) {
      const g = gesture.current;
      if (!g || g.type === "pan") return;
      const r = surface.current!.getBoundingClientRect(),
        speed = (v: number, min: number, max: number) =>
          Math.max(
            -1,
            Math.min(
              1,
              Math.max(0, (min + 28 - v) / 28) -
                Math.max(0, (v - max + 28) / 28),
            ),
          );
      const dx = speed(g.pointer.x, r.left, r.right),
        dy = speed(g.pointer.y, r.top, r.bottom);
      if (dx || dy) {
        const dt = Math.min(40, now - last) * 0.6;
        camera.current.x += dx * dt;
        camera.current.y += dy * dt;
        update();
        redraw();
      }
      last = now;
      frame.current = requestAnimationFrame(edgePan);
    }
    if (type !== "pan") frame.current = requestAnimationFrame(edgePan);
    redraw();
  }
  function finish(e: ReactPointerEvent, cancel = false) {
    const g = gesture.current;
    if (!g) return;
    gesture.current = null;
    cancelAnimationFrame(frame.current);
    if (!cancel && !disabled) {
      if (g.type === "move") onMove(g.key, g.current);
      if (g.type === "wire") {
        const to = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest<HTMLElement>("[data-flow-node]")?.dataset.flowNode;
        if (to && to !== g.key) onConnect(g.key, g.port, to);
      }
    }
    redraw();
  }
  const points = new Map(
    nodes.map((n) => [
      n.id,
      gesture.current?.type === "move" && gesture.current.key === n.id
        ? gesture.current.current
        : n.point,
    ]),
  );
  const c = camera.current,
    transform = "translate(" + c.x + " " + c.y + ") scale(" + c.z + ")";
  const out = (key: string, i: number) => {
    const p = points.get(key)!;
    return { x: p.x + width, y: p.y + 82 + i * 32 + 16 };
  };
  const wires = nodes.flatMap((n) =>
    n.rows.flatMap((row, i) =>
      row.targets.flatMap((target) => {
        const pos = points.get(target);
        if (!pos) return [];
        const a = out(n.id, i),
          b = { x: pos.x, y: pos.y + 17 },
          d = curve(a, b);
        return [
          <g key={JSON.stringify([n.id, row.id, target])} className={css.wire}>
            <path d={d} className={row.fixed ? css.fixed : css.ink} />
            {!row.fixed && !disabled && (
              <>
                <path d={d} className={css.hit} />
                <g
                  className={css.cut}
                  transform={
                    "translate(" + (a.x + b.x) / 2 + " " + (a.y + b.y) / 2 + ")"
                  }
                  role="button"
                  tabIndex={0}
                  aria-label={"Desconectar " + row.label}
                  onClick={() => onConnect(n.id, row.id, null)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onConnect(n.id, row.id, null);
                    }
                  }}
                >
                  <circle r="12" />
                  <Trash2 x="-7" y="-7" width="14" height="14" />
                </g>
              </>
            )}
          </g>,
        ];
      }),
    ),
  );
  const g = gesture.current;
  return (
    <div
      ref={surface}
      className={css.surface}
      aria-label="Mapa de perguntas"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.code === "Space" && e.target === surface.current) {
          e.preventDefault();
          space.current = true;
          surface.current!.classList.add(css.grab);
        }
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!disabled)
          onAdd(
            e.dataTransfer.getData("application/atendhub-block"),
            world({ x: e.clientX, y: e.clientY }),
          );
      }}
      onPointerDownCapture={(e) => {
        if (
          space.current ||
          e.button === 1 ||
          (e.button === 0 && e.target === surface.current)
        )
          begin(e, "pan", "", "", { x: c.x, y: c.y });
      }}
      onPointerDown={() => surface.current?.focus({ preventScroll: true })}
      onPointerMove={(e) => {
        const g = gesture.current;
        if (!g) return;
        g.pointer = { x: e.clientX, y: e.clientY };
        if (g.type === "pan") {
          c.x = g.origin.x + e.clientX - g.start.x;
          c.y = g.origin.y + e.clientY - g.start.y;
        } else update();
        redraw();
      }}
      onPointerUp={(e) => finish(e)}
      onPointerCancel={(e) => finish(e, true)}
      onLostPointerCapture={(e) => finish(e, true)}
    >
      <svg className={css.lines} aria-label="Conexões">
        <g transform={transform}>
          {wires}
          {g?.type === "wire" && (
            <path className={css.fixed} d={curve(g.origin, g.current)} />
          )}
        </g>
      </svg>
      <div
        className={css.plane}
        style={{
          transform:
            "translate(" + c.x + "px," + c.y + "px) scale(" + c.z + ")",
        }}
      >
        {nodes.map((n) => {
          const p = points.get(n.id)!;
          return (
            <div
              key={n.id}
              data-flow-node={n.id}
              onPointerDown={(event) => {
                if (!(event.target as Element).closest("button, input, textarea, select, a")) {
                  begin(event, "move", n.id, "", p);
                }
              }}
              className={css.node}
              style={{ left: p.x, top: p.y }}
            >
              <div
                className={css.bar}
                style={{ background: n.tone }}
                onPointerDown={(e) => {
                  if (!(e.target as HTMLElement).closest("button"))
                    begin(e, "move", n.id, "", p);
                }}
              >
                <i className={css.entry} />
                <b>{n.kind}</b>
                <button
                  disabled={disabled}
                  aria-label={"Configurar " + n.title}
                  onClick={() => onEdit(n.id)}
                >
                  <Settings2 size={14} />
                </button>
                {!n.id.startsWith("@") && (
                  <button
                    disabled={disabled}
                    aria-label={"Duplicar " + n.title}
                    onClick={() => onDuplicate(n.id)}
                  >
                    <Copy size={14} />
                  </button>
                )}
                <button
                  disabled={disabled}
                  aria-label={"Excluir " + n.title}
                  onClick={() => onDelete(n.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
              {n.id === "@contact" ? (
                <button
                  disabled={disabled}
                  className={css.title}
                  onClick={() => onEdit(n.id)}
                >
                  {n.title}
                </button>
              ) : (
                <textarea
                  rows={2}
                  className={css.nodeTitle}
                  aria-label={
                    n.id === "@end"
                      ? "Mensagem de conclusão"
                      : "Texto da pergunta"
                  }
                  disabled={disabled}
                  value={n.title}
                  onChange={(e) => onTitle(n.id, e.target.value)}
                />
              )}
              {n.rows.map((row, i) => (
                <div key={row.id} className={css.row}>
                  {row.editable && (
                    <input
                      aria-label="Texto da alternativa"
                      className={css.optionLabel}
                      disabled={disabled}
                      value={row.label}
                      onChange={(e) => onLabel(n.id, row.id, e.target.value)}
                    />
                  )}
                  <button
                    disabled={disabled || row.fixed}
                    title={"Configurar " + row.label}
                    onClick={() => onEdit(n.id, row.id)}
                  >
                    {!row.editable && row.label}
                    <Settings2 size={12} />
                  </button>
                  <button
                    disabled={disabled || row.fixed}
                    className={css.pin}
                    data-missing={!row.targets.length}
                    aria-label={"Conectar " + row.label}
                    onPointerDown={(e) =>
                      begin(e, "wire", n.id, row.id, out(n.id, i))
                    }
                    onClick={(e) => {
                      if (e.detail === 0) onEdit(n.id, row.id);
                    }}
                  />
                </div>
              ))}
              {n.extra}
            </div>
          );
        })}
      </div>
      <div className={css.controls}>
        <button aria-label="Diminuir zoom" onClick={() => zoom(0.8)}>
          <Minus size={16} />
        </button>
        <output>{Math.round(c.z * 100)}%</output>
        <button aria-label="Aumentar zoom" onClick={() => zoom(1.25)}>
          <Plus size={16} />
        </button>
        <button aria-label="Enquadrar fluxo" onClick={() => fit()}>
          <Scan size={16} />
        </button>
      </div>
    </div>
  );
}
