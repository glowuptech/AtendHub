import { useState, type ReactNode } from "react";
import { ChevronDown, Pencil } from "lucide-react";
import { FontPicker } from "./font-picker";
import type { Typography } from "./model";
import styles from "./page.module.css";

export function StyleSections({
  sections,
}: {
  sections: { label: string; content: ReactNode }[];
}) {
  const [active, setActive] = useState<string | null>(
    sections[0]?.label ?? null,
  );
  return (
    <div className={styles.styleSections}>
      {sections.map(({ label, content }) => (
        <section key={label}>
          <button
            type="button"
            className={styles.styleSectionToggle}
            aria-expanded={active === label}
            onClick={() => setActive(active === label ? null : label)}
          >
            <ChevronDown size={15} aria-hidden="true" />
            {label}
          </button>
          {active === label && (
            <div className={styles.styleSectionBody}>{content}</div>
          )}
        </section>
      ))}
    </div>
  );
}

export function NumericStyle({
  label,
  value,
  fallback,
  min,
  max,
  step = 1,
  unit = "px",
  mark,
  change,
}: {
  label: string;
  value?: number;
  fallback: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  mark?: ReactNode;
  change: (value?: number) => void;
}) {
  const [input, setInput] = useState<string | null>(null);
  return (
    <div className={styles.numericStyle}>
      <span>
        {label}
        {mark} <small>{unit}</small>
      </span>
      <div>
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value ?? fallback}
          onChange={(e) => change(e.currentTarget.valueAsNumber)}
        />
        <input
          type="number"
          aria-label={label + (unit ? " (" + unit + ")" : "")}
          min={min}
          max={max}
          step={step}
          value={input ?? value ?? ""}
          placeholder={String(fallback)}
          onBlur={() => setInput(null)}
          onChange={(e) => {
            setInput(e.currentTarget.value);
            const n = e.currentTarget.valueAsNumber;
            if (!e.currentTarget.value) change(undefined);
            else if (Number.isFinite(n) && n >= min && n <= max) change(n);
          }}
        />
      </div>
      {value !== undefined && (
        <button
          type="button"
          aria-label={"Restaurar padrão de " + label.toLowerCase()}
          onClick={() => change(undefined)}
        >
          Restaurar padrão
        </button>
      )}
    </div>
  );
}

export function PencilPanel({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className={styles.pencilRow}>
        <span>{label}</span>
        <button
          type="button"
          aria-label={"Editar " + label.toLowerCase()}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <Pencil size={15} />
        </button>
      </div>
      {open && <div className={styles.pencilPanel}>{children}</div>}
    </div>
  );
}

export function TypographyEditor({
  clientId,
  value,
  change,
  mark,
  defaultSize = 16,
  defaultLine = 1.55,
}: {
  clientId: string;
  value: Typography;
  change: (patch: Partial<Typography>) => void;
  mark?: (key: keyof Typography) => ReactNode;
  defaultSize?: number;
  defaultLine?: number;
}) {
  return (
    <>
      <FontPicker
        clientId={clientId}
        value={value.font}
        mark={mark?.("font")}
        onChange={(font) => change({ font })}
      />
      {(
        [
          ["size", "Tamanho da fonte", 10, 120, 1, defaultSize, "px"],
          [
            "lineHeight",
            "Espaçamento entre linhas",
            0.8,
            3,
            0.05,
            defaultLine,
            "×",
          ],
          ["letterSpacing", "Espaçamento entre letras", -2, 12, 0.1, 0, "px"],
          ["wordSpacing", "Espaçamento entre palavras", -5, 30, 0.1, 0, "px"],
        ] as const
      ).map(([key, label, min, max, step, fallback, unit]) => (
        <NumericStyle
          key={key}
          label={label}
          value={value[key]}
          min={min}
          max={max}
          step={step}
          fallback={fallback}
          unit={unit}
          mark={mark?.(key)}
          change={(n) => change({ [key]: n })}
        />
      ))}
      {(
        [
          ["weight", "Peso da fonte", ["400", "500", "600", "700", "800"]],
          [
            "textTransform",
            "Transformação",
            ["none", "uppercase", "lowercase", "capitalize"],
          ],
          ["fontStyle", "Estilo da fonte", ["normal", "italic"]],
          [
            "textDecoration",
            "Decoração",
            ["none", "underline", "line-through"],
          ],
        ] as const
      ).map(([key, label, options]) => (
        <label key={key}>
          <span>
            {label}
            {mark?.(key)}
          </span>
          <select
            value={value[key] ?? ""}
            onChange={(e) => change({ [key]: e.target.value || undefined })}
          >
            <option value="">Padrão</option>
            {options.map((option) => (
              <option key={option} value={option}>
                {optionNames[option] ?? option}
              </option>
            ))}
          </select>
        </label>
      ))}
    </>
  );
}
const optionNames: Record<string, string> = {
  none: "Nenhuma",
  uppercase: "Maiúsculas",
  lowercase: "Minúsculas",
  capitalize: "Iniciais maiúsculas",
  normal: "Normal",
  italic: "Itálico",
  underline: "Sublinhado",
  "line-through": "Tachado",
};
