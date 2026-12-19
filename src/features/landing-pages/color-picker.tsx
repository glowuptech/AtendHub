"use client";

import {
  useId,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Copy, Pipette, RotateCcw } from "lucide-react";
import {
  landingColorPattern,
  pickerHex,
  readPickerColor,
  type PickerColor,
} from "./color-value";
import styles from "./page.module.css";

type ColorSampler = new () => { open: () => Promise<{ sRGBHex: string }> };
const clamp = (value: number) => Math.max(0, Math.min(1, value));

export function ColorPicker({
  label,
  value,
  fallback,
  mark,
  change,
  reset,
}: {
  label: string;
  value?: string;
  fallback: string;
  mark?: ReactNode;
  change: (value: string) => void;
  reset: () => void;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const hexInput = useRef<HTMLInputElement>(null);
  const [edited, setEdited] = useState<string>();
  const [picked, setPicked] = useState<{ hex: string; color: PickerColor }>();
  const [notice, setNotice] = useState("");
  const hex = value ?? fallback;
  const color = picked?.hex === hex ? picked.color : readPickerColor(hex);
  const eyeDropper =
    typeof window === "undefined"
      ? undefined
      : (window as Window & { EyeDropper?: ColorSampler }).EyeDropper;

  function update(patch: Partial<PickerColor>) {
    const next = { ...color, ...patch };
    const nextHex = pickerHex(next);
    setPicked({ hex: nextHex, color: next });
    change(nextHex);
  }

  function show() {
    const panel = popup.current;
    const anchor = trigger.current?.getBoundingClientRect();
    if (!panel || !anchor) return;
    if (panel.matches(":popover-open")) {
      panel.hidePopover();
      return;
    }
    setNotice("");
    setEdited(undefined);
    panel.showPopover();
    const { width, height } = panel.getBoundingClientRect();
    panel.style.left =
      Math.max(
        8,
        Math.min(anchor.right - width, window.innerWidth - width - 8),
      ) + "px";
    const below = anchor.bottom + 6;
    panel.style.top =
      Math.max(
        8,
        below + height <= window.innerHeight - 8
          ? below
          : Math.min(anchor.top - height - 6, window.innerHeight - height - 8),
      ) + "px";
  }

  function updatePlane(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    update({
      saturation: clamp((event.clientX - bounds.left) / bounds.width),
      brightness: 1 - clamp((event.clientY - bounds.top) / bounds.height),
    });
  }

  function commitHex() {
    if (edited === undefined) return;
    const text = edited.trim();
    const next = text.startsWith("#") ? text : "#" + text;
    if (landingColorPattern.test(next)) {
      change(next.toLowerCase());
      setNotice("");
    } else setNotice("Informe um código HEX de 6 ou 8 dígitos.");
    setEdited(undefined);
  }

  async function copyHex() {
    try {
      await navigator.clipboard.writeText(hex.toUpperCase());
      setNotice("Código copiado.");
    } catch {
      hexInput.current?.select();
      setNotice("Código selecionado. Use o atalho de copiar.");
    }
  }

  async function sample() {
    if (!eyeDropper) return;
    try {
      const { sRGBHex } = await new eyeDropper().open();
      if (landingColorPattern.test(sRGBHex))
        update({ ...readPickerColor(sRGBHex), alpha: color.alpha });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setNotice("O navegador não conseguiu usar o conta-gotas.");
    }
  }

  return (
    <div className={styles.colorField}>
      <span>
        {label}
        {mark}
      </span>
      <button
        ref={trigger}
        type="button"
        className={styles.colorTrigger}
        aria-label={label}
        aria-haspopup="dialog"
        aria-controls={id}
        title={hex.toUpperCase()}
        popoverTarget={id}
        onClick={(event) => {
          event.preventDefault();
          show();
        }}
      >
        <span className={styles.colorChecker}>
          <span style={{ backgroundColor: hex }} />
        </span>
      </button>
      <div
        id={id}
        ref={popup}
        popover="auto"
        className={styles.colorPopover}
        role="dialog"
        aria-label={label}
      >
        <header>
          <strong>{label}</strong>
          <button
            type="button"
            aria-label="Restaurar cor original"
            title="Restaurar cor original"
            onClick={() => {
              setEdited(undefined);
              setPicked(undefined);
              reset();
              setNotice("Cor restaurada.");
            }}
          >
            <RotateCcw size={15} />
          </button>
          <button
            type="button"
            aria-label="Conta-gotas"
            title={
              eyeDropper
                ? "Conta-gotas"
                : "Conta-gotas indisponível neste navegador"
            }
            disabled={!eyeDropper}
            onClick={() => void sample()}
          >
            <Pipette size={15} />
          </button>
        </header>
        <div className={styles.colorPopoverBody}>
          <div
            className={styles.colorPlane}
            style={{ backgroundColor: "hsl(" + color.hue + " 100% 50%)" }}
            tabIndex={0}
            aria-label="Saturação e brilho. Use as setas para ajustar."
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              updatePlane(event);
            }}
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId))
                updatePlane(event);
            }}
            onKeyDown={(event) => {
              const step = event.shiftKey ? 0.1 : 0.01;
              const horizontal =
                event.key === "ArrowLeft"
                  ? -step
                  : event.key === "ArrowRight"
                    ? step
                    : 0;
              const vertical =
                event.key === "ArrowDown"
                  ? -step
                  : event.key === "ArrowUp"
                    ? step
                    : 0;
              if (horizontal || vertical) {
                event.preventDefault();
                update({
                  saturation: clamp(color.saturation + horizontal),
                  brightness: clamp(color.brightness + vertical),
                });
              }
            }}
          >
            <span
              style={{
                left: color.saturation * 100 + "%",
                top: (1 - color.brightness) * 100 + "%",
              }}
            />
          </div>
          <label className={styles.colorRange}>
            Matiz
            <input
              type="range"
              className={styles.hueRange}
              aria-label="Matiz"
              min={0}
              max={359}
              value={Math.round(color.hue) % 360}
              onChange={(event) =>
                update({ hue: event.currentTarget.valueAsNumber })
              }
            />
          </label>
          <label className={styles.colorRange}>
            Opacidade <small>{Math.round(color.alpha * 100)}%</small>
            <input
              type="range"
              className={styles.alphaRange}
              aria-label="Opacidade"
              min={0}
              max={100}
              value={Math.round(color.alpha * 100)}
              style={{
                backgroundImage:
                  "linear-gradient(90deg, transparent, " +
                  hex.slice(0, 7) +
                  "), repeating-conic-gradient(#d0c9db 0% 25%, white 0% 50%)",
              }}
              onChange={(event) =>
                update({ alpha: event.currentTarget.valueAsNumber / 100 })
              }
            />
          </label>
          <div className={styles.hexField}>
            <label htmlFor={id + "-hex"}>HEX</label>
            <input
              id={id + "-hex"}
              ref={hexInput}
              value={edited ?? hex.toUpperCase()}
              maxLength={9}
              spellCheck={false}
              onChange={(event) => setEdited(event.target.value)}
              onBlur={commitHex}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitHex();
                }
              }}
            />
            <button
              type="button"
              aria-label="Copiar HEX"
              title="Copiar HEX"
              onClick={() => void copyHex()}
            >
              <Copy size={15} />
            </button>
          </div>
          {notice && <small role="status">{notice}</small>}
        </div>
      </div>
    </div>
  );
}
