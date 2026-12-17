"use client";
import { resolveSpacing, sides } from "./spacing";
import { SpacingControl } from "./spacing-control";
import { deviceMark, DeviceSettings } from "./responsive";
import { ImageField, type UploadImage } from "./image-field";
import { FontPicker } from "./font-picker";
import { useState } from "react";
import {
  PanelsTopLeft,
  Heading1,
  Heading2,
  Heading3,
  Type,
  Image as ImageIcon,
  Video,
  MousePointer2,
  List,
  Tag,
  Minus,
  Space,
  Copy,
  Trash2,
} from "lucide-react";
import { mobileDesign, names, type Block } from "./model";
import styles from "./page.module.css";
export const widgetMime = "application/x-landing-widget";
export const blockMime = "application/x-landing-element";
const icons = {
  group: PanelsTopLeft,
  h1: Heading1,
  h2: Heading2,
  h3: Heading3,
  text: Type,
  image: ImageIcon,
  video: Video,
  button: MousePointer2,
  list: List,
  price: Tag,
  divider: Minus,
  spacer: Space,
};
export function Library({
  insert,
  nested,
}: {
  nested: boolean;
  insert: (type: Block["type"]) => void;
}) {
  const [query, setQuery] = useState("");
  const keys = (Object.keys(names) as Block["type"][]).filter(
    (t) =>
      (!nested || t !== "group") &&
      names[t]
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .includes(
          query
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase(),
        ),
  );
  return (
    <>
      <h3>Biblioteca de elementos</h3>
      <input
        type="search"
        aria-label="Buscar elemento"
        placeholder="Buscar elemento"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className={styles.tiles}>
        {keys.map((t) => {
          const Icon = icons[t];
          return (
            <button
              key={t}
              draggable
              onDragStart={(e) => e.dataTransfer.setData(widgetMime, t)}
              onClick={() => insert(t)}
            >
              <Icon size={22} />
              {names[t]}
            </button>
          );
        })}
      </div>
      {!keys.length && <p>Nenhum elemento encontrado.</p>}
    </>
  );
}
const alignments = [
  ["left", "Esquerda"],
  ["center", "Centro"],
  ["right", "Direita"],
] as const;
type Alignment = (typeof alignments)[number][0];
function AlignmentInput({
  mark,
  label,
  value,
  onChange,
}: {
  mark?: React.ReactNode;
  label: string;
  value?: Alignment;
  onChange: (value?: Alignment) => void;
}) {
  return (
    <label>
      <span>
        {label}
        {mark}
      </span>
      <select
        value={value ?? ""}
        onChange={(e) =>
          onChange(e.target.value ? (e.target.value as Alignment) : undefined)
        }
      >
        <option value="">Herdar da seção</option>
        {alignments.map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Inspector({
  mobile,
  uploadImage,
  block: b,
  clientId,
  change,
  duplicate,
  remove,
}: {
  mobile: boolean;
  uploadImage: UploadImage;
  block: Block;
  clientId: string;
  change: (patch: Partial<Block>) => void;
  duplicate: () => void;
  remove: () => void;
}) {
  const [tab, setTab] = useState("Conteúdo");
  const design = mobile ? mobileDesign(b) : (b.design ?? {});
  const key = mobile ? "mobileDesign" : "design";
  const mark = (prop: keyof typeof design) =>
    deviceMark(mobile, b.mobileDesign?.[prop]);
  const apply = (patch: Partial<NonNullable<Block["design"]>>) => {
    const next = { ...b[key], ...patch };
    if (mobile)
      for (const prop of ["padding", "margin"] as const) {
        const box = patch[prop];
        if (!box || typeof box !== "object" || box.linked) continue;
        const previous = resolveSpacing(design[prop]);
        const saved = resolveSpacing(b.mobileDesign?.[prop]);
        const delta = { ...saved, linked: false };
        for (const side of sides) {
          if (box[side] !== previous[side]) delta[side] = box[side];
          if (delta[side] === undefined) delete delta[side];
        }
        next[prop] = delta;
      }
    for (const k of Object.keys(next) as (keyof typeof next)[])
      if (next[k] === undefined) delete next[k];
    change({ [key]: next });
  };
  return (
    <>
      <h3>{names[b.type]}</h3>
      <div className={styles.tabs}>
        {["Conteúdo", "Estilo"].map((t) => (
          <button aria-pressed={tab === t} key={t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === "Conteúdo" ? (
        <>
          {mobile && (
            <small>
              O conteúdo é compartilhado. Na aba Estilo, os ajustes valem para o
              celular.
            </small>
          )}
          {["h1", "h2", "h3"].includes(b.type) && (
            <label>
              Nível do título
              <select
                value={b.type}
                onChange={(e) =>
                  change({ type: e.target.value as Block["type"] })
                }
              >
                {["h1", "h2", "h3"].map((t) => (
                  <option key={t} value={t}>
                    {t.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!["spacer", "divider"].includes(b.type) && (
            <label>
              {b.type === "image"
                ? "Texto alternativo"
                : b.type === "list"
                  ? "Um item por linha"
                  : "Conteúdo"}
              <textarea
                value={b.text}
                onChange={(e) => change({ text: e.target.value })}
              />
            </label>
          )}
          {b.type === "image" && (
            <ImageField
              label="Imagem do elemento"
              value={b.url}
              upload={uploadImage}
              change={(url) => change({ url })}
            />
          )}
          {["video", "button"].includes(b.type) && (
            <label>
              URL HTTPS
              <input
                value={b.url}
                onChange={(e) => change({ url: e.target.value })}
              />
            </label>
          )}
          {b.type === "button" && (
            <label>
              Evento ao clicar
              <select
                value={b.event}
                onChange={(e) =>
                  change({ event: e.target.value as Block["event"] })
                }
              >
                {["", "Contact", "InitiateCheckout", "ViewContent"].map((v) => (
                  <option key={v} value={v}>
                    {v || "Sem evento"}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      ) : (
        <>
          <DeviceSettings
            mobile={mobile}
            values={b.mobileDesign}
            reset={(k) => apply({ [k]: undefined })}
          />
          {["h1", "h2", "h3", "text", "list", "price", "button"].includes(
            b.type,
          ) && (
            <>
              <FontPicker
                mark={mark("font")}
                clientId={clientId}
                value={design.font}
                onChange={(font) => apply({ font })}
              />
              {(
                [
                  [
                    "letterSpacing",
                    "Espaçamento entre letras",
                    -2,
                    12,
                    0.1,
                    0,
                    "px",
                  ],
                  [
                    "lineHeight",
                    "Espaçamento entre linhas",
                    0.8,
                    3,
                    0.05,
                    b.type === "text" || b.type === "list" ? 1.55 : 1.2,
                    "×",
                  ],
                ] as const
              ).map(([key, label, min, max, step, initial, unit]) => {
                const value = design[key];
                const display =
                  value === undefined
                    ? "Padrão"
                    : value.toLocaleString("pt-BR") + " " + unit;
                return (
                  <div key={key} className={styles.typeSlider}>
                    <label>
                      <span>
                        <span>
                          {label}
                          {mark(key)}
                        </span>
                        <small>{display}</small>
                      </span>
                      <input
                        type="range"
                        aria-label={label}
                        aria-valuetext={display}
                        min={min}
                        max={max}
                        step={step}
                        value={value ?? initial}
                        onChange={(e) =>
                          apply({ [key]: e.currentTarget.valueAsNumber })
                        }
                      />
                    </label>
                    {value !== undefined && (
                      <button
                        type="button"
                        aria-label={
                          "Restaurar padrão de " + label.toLowerCase()
                        }
                        onClick={() => apply({ [key]: undefined })}
                      >
                        Restaurar padrão
                      </button>
                    )}
                  </div>
                );
              })}
              <AlignmentInput
                mark={mark("textAlign")}
                label={
                  b.type === "button"
                    ? "Texto dentro do botão"
                    : "Alinhamento do texto"
                }
                value={design.textAlign}
                onChange={(textAlign) => apply({ textAlign })}
              />
            </>
          )}
          {b.type === "button" && (
            <>
              <AlignmentInput
                mark={mark("buttonPosition")}
                label="Posição do botão na coluna"
                value={design.buttonPosition}
                onChange={(buttonPosition) => apply({ buttonPosition })}
              />
              <label>
                <span>Largura do botão (%){mark("buttonWidth")}</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  placeholder="Automática"
                  value={design.buttonWidth ?? ""}
                  onChange={(e) => {
                    const width = e.target.valueAsNumber;
                    if (!e.target.value) apply({ buttonWidth: undefined });
                    else if (
                      Number.isInteger(width) &&
                      width >= 1 &&
                      width <= 100
                    )
                      apply({ buttonWidth: width });
                  }}
                />
              </label>
            </>
          )}
          {(
            [
              [
                "size",
                b.type === "spacer" ? "Altura" : "Tamanho da fonte",
                10,
                120,
              ],

              ["radius", "Raio dos cantos", 0, 100],
            ] as const
          ).map(([key, label, min, max]) => (
            <label key={key}>
              <span>
                {label} (px){mark(key)}
              </span>
              <input
                type="number"
                value={design[key] ?? ""}
                placeholder="Padrão"
                min={min}
                max={max}
                onChange={(e) =>
                  apply({
                    [key]:
                      e.target.value === ""
                        ? undefined
                        : Number(e.target.value),
                  })
                }
              />
            </label>
          ))}
          <SpacingControl
            mark={mark("padding")}
            title="Padding"
            min={0}
            value={design.padding}
            onChange={(padding) => apply({ padding })}
          />
          <SpacingControl
            mark={mark("margin")}
            title="Margem"
            min={-1000}
            value={design.margin}
            onChange={(margin) => apply({ margin })}
          />
          <label>
            <span>Peso da fonte{mark("weight")}</span>
            <select
              value={design.weight ?? ""}
              onChange={(e) =>
                apply({
                  weight: (e.target.value || undefined) as typeof design.weight,
                })
              }
            >
              {["", "400", "500", "600", "700", "800"].map((v) => (
                <option key={v} value={v}>
                  {v || "Herdar da seção"}
                </option>
              ))}
            </select>
          </label>
          {(
            [
              ["ink", "Cor do texto"],
              ["fill", "Cor de fundo"],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              <span>
                {label}
                {mark(key)}
              </span>
              <input
                type="color"
                value={design[key] ?? (key === "ink" ? "#202633" : "#ffffff")}
                onChange={(e) => apply({ [key]: e.target.value })}
              />
            </label>
          ))}
          <button onClick={() => change({ [key]: undefined })}>
            {mobile
              ? "Herdar todo o estilo do desktop"
              : "Restaurar estilo da seção"}
          </button>
        </>
      )}
      <div className={styles.actions}>
        <button onClick={duplicate}>
          <Copy size={14} /> Duplicar
        </button>
        <button onClick={remove}>
          <Trash2 size={14} /> Excluir
        </button>
      </div>
    </>
  );
}
