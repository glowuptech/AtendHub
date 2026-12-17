import { Link2, Unlink2 } from "lucide-react";
import {
  resolveSpacing,
  sideLabels,
  sides,
  uniform,
  type Spacing,
} from "./spacing";
import styles from "./page.module.css";

export function SpacingControl({
  mark,
  title,
  min,
  value,
  onChange,
}: {
  mark?: React.ReactNode;
  title: string;
  min: number;
  value?: Spacing | number;
  onChange: (value: Spacing) => void;
}) {
  const box = resolveSpacing(value);
  const label = box.linked ? "Desvincular lados" : "Vincular lados";
  return (
    <fieldset className={styles.spacing}>
      <legend>
        {title === "Padding" ? "Espaçamento interno (padding)" : title} · px{" "}
        {mark}
      </legend>
      <div className={styles.spacingRow}>
        {sides.map((side) => (
          <label key={side}>
            {sideLabels[side]}
            <input
              type="number"
              step="any"
              min={min}
              max={1000}
              placeholder="—"
              aria-label={title + " · " + sideLabels[side]}
              value={box[side] ?? ""}
              onChange={(e) => {
                const next =
                  e.target.value === "" ? undefined : e.target.valueAsNumber;
                if (
                  next !== undefined &&
                  (!Number.isFinite(next) || next < min || next > 1000)
                )
                  return;
                onChange(box.linked ? uniform(next) : { ...box, [side]: next });
              }}
            />
          </label>
        ))}
        <button
          type="button"
          aria-pressed={box.linked}
          aria-label={label + " · " + title}
          title={label}
          onClick={() =>
            onChange(
              box.linked
                ? { ...box, linked: false }
                : uniform(
                    sides.map((side) => box[side]).find((v) => v !== undefined),
                  ),
            )
          }
        >
          {box.linked ? <Link2 size={16} /> : <Unlink2 size={16} />}
        </button>
      </div>
    </fieldset>
  );
}
