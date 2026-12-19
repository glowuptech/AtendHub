"use client";
import { ImageDisplayControls } from "./image-display-controls";
import { ColorPicker } from "./color-picker";
import { ButtonSettings } from "./button-settings";
import { TextRevision } from "./text-revision";
import { resolveSpacing, sides } from "./spacing";
import { SpacingControl } from "./spacing-control";
import { deviceMark, DeviceSettings } from "./responsive";
import { ImageField, type UploadImage } from "./image-field";
import {
  NumericStyle,
  PencilPanel,
  StyleSections,
  TypographyEditor,
} from "./inspector-controls";
import { useState } from "react";
import {
  Anchor,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  RotateCcw,
  PanelsTopLeft,
  Quote,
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
import {
  emptyReview,
  mobileDesign,
  names,
  type Block,
  type Typography,
} from "./model";
import styles from "./page.module.css";
export const widgetMime = "application/x-landing-widget";
export const blockMime = "application/x-landing-element";
const icons = {
  group: PanelsTopLeft,
  anchor: Anchor,
  testimonial: Quote,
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
  ["left", "Esquerda", AlignLeft],
  ["center", "Centro", AlignCenter],
  ["right", "Direita", AlignRight],
  ["justify", "Justificado", AlignJustify],
] as const;
type Alignment = (typeof alignments)[number][0];
function AlignmentInput({
  mark,
  label,
  value,
  onChange,
  justify = false,
}: {
  mark?: React.ReactNode;
  label: string;
  value?: Alignment;
  onChange: (value?: Alignment) => void;
  justify?: boolean;
}) {
  return (
    <div className={styles.alignmentField}>
      <span>
        {label}
        {mark}
      </span>
      <div role="group" aria-label={label} className={styles.alignmentButtons}>
        {alignments
          .filter(([key]) => justify || key !== "justify")
          .map(([key, name, Icon]) => (
            <button
              type="button"
              key={key}
              title={name}
              aria-label={name}
              aria-pressed={value === key}
              onClick={() => onChange(key)}
            >
              <Icon size={16} aria-hidden="true" />
            </button>
          ))}
        <button
          type="button"
          title="Herdar alinhamento"
          aria-label="Herdar alinhamento"
          aria-pressed={!value}
          onClick={() => onChange(undefined)}
        >
          <RotateCcw size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
export function Inspector({
  anchors,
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
  anchors: Block[];
  clientId: string;
  change: (patch: Partial<Block>) => void;
  duplicate: () => void;
  remove: () => void;
}) {
  const [tab, setTab] = useState("Conteúdo");
  const [hover, setHover] = useState(false);
  const revisable = ["h1", "h2", "h3", "text"].includes(b.type);
  const hoverable = revisable || b.type === "button";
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
  const testimonial = b.type === "testimonial";
  const textElement = [
    "h1",
    "h2",
    "h3",
    "text",
    "list",
    "price",
    "button",
  ].includes(b.type);
  const positioned = b.type === "button" || testimonial;
  const review = b.review ?? emptyReview;
  const reviewChange = (patch: Partial<typeof review>) =>
    change({ review: { ...review, ...patch } });
  const color = (
    prop:
      | "ink"
      | "fill"
      | "avatarColor"
      | "borderColor"
      | "starColor"
      | "hoverBorderColor",
    label: string,
    fallback: string,
  ) => (
    <ColorPicker
      label={label}
      value={design[prop]}
      fallback={fallback}
      mark={mark(prop)}
      change={(value) => apply({ [prop]: value })}
      reset={() => apply({ [prop]: undefined })}
    />
  );

  const corners = (
    <NumericStyle
      label="Raio dos cantos"
      min={0}
      max={100}
      fallback={testimonial ? 14 : 0}
      value={design.radius}
      mark={mark("radius")}
      change={(radius) => apply({ radius })}
    />
  );
  const position = positioned && (
    <>
      <AlignmentInput
        mark={mark("buttonPosition")}
        label={testimonial ? "Posição na coluna" : "Posição do botão na coluna"}
        value={design.buttonPosition}
        onChange={(buttonPosition) => {
          if (buttonPosition !== "justify") apply({ buttonPosition });
        }}
      />
      <NumericStyle
        label={testimonial ? "Largura do cartão" : "Largura do botão"}
        unit="%"
        min={1}
        max={100}
        fallback={100}
        value={design.buttonWidth}
        change={(buttonWidth) => apply({ buttonWidth })}
        mark={mark("buttonWidth")}
      />
    </>
  );
  const textStyles = (
    value: Typography,
    update: (patch: Partial<Typography>) => void,
    root = false,
  ) => (
    <>
      {root && hoverable && (
        <div className={styles.tabs} aria-label="Estado das cores">
          <button
            type="button"
            aria-pressed={!hover}
            onClick={() => setHover(false)}
          >
            Normal
          </button>
          <button
            type="button"
            aria-pressed={hover}
            onClick={() => setHover(true)}
          >
            Ao passar o mouse
          </button>
        </div>
      )}
      {root && hoverable && hover ? (
        <>
          {(
            [
              "hoverInk",
              ...(b.type === "button" ? ["hoverFill" as const] : []),
            ] as const
          ).map((prop) => (
            <ColorPicker
              key={prop}
              label={
                prop === "hoverInk"
                  ? "Cor do texto ao passar o mouse"
                  : "Cor do botão ao passar o mouse"
              }
              value={design[prop]}
              fallback={prop === "hoverFill" ? "#5943aa" : "#202633"}
              mark={mark(prop)}
              change={(value) => apply({ [prop]: value })}
              reset={() => apply({ [prop]: undefined })}
            />
          ))}
        </>
      ) : (
        <>
          <ColorPicker
            label="Cor do texto"
            value={value.ink}
            fallback={b.type === "button" ? "#ffffff" : "#202633"}
            change={(ink) => update({ ink })}
            reset={() => update({ ink: undefined })}
          />
          {root &&
            b.type === "button" &&
            color("fill", "Cor de fundo", "#5943aa")}
        </>
      )}
      <PencilPanel label="Tipografia">
        <TypographyEditor
          clientId={clientId}
          value={value}
          change={update}
          mark={root ? mark : undefined}
          defaultSize={b.type === "h1" ? 42 : b.type === "h2" ? 32 : 16}
        />
      </PencilPanel>
      <PencilPanel label="Sombra do texto">
        <ColorPicker
          label="Cor da sombra"
          value={value.shadowColor}
          fallback="#000000"
          change={(shadowColor) =>
            update({ shadowColor, shadowBlur: value.shadowBlur ?? 3 })
          }
          reset={() => update({ shadowColor: undefined })}
        />
        <NumericStyle
          label="Desfoque da sombra"
          min={0}
          max={30}
          fallback={0}
          value={value.shadowBlur}
          change={(shadowBlur) => update({ shadowBlur })}
        />
        <NumericStyle
          label="Deslocamento horizontal"
          min={-30}
          max={30}
          fallback={0}
          value={value.shadowX}
          change={(shadowX) => update({ shadowX })}
        />
        <NumericStyle
          label="Deslocamento vertical"
          min={-30}
          max={30}
          fallback={1}
          value={value.shadowY}
          change={(shadowY) => update({ shadowY })}
        />
      </PencilPanel>
    </>
  );
  const buttonAppearance = b.type === "button" && (
    <>
      {hover &&
        color("hoverBorderColor", "Cor da borda ao passar o mouse", "#5943aa")}
      <ColorPicker
        label={
          hover
            ? "Cor final do degradê ao passar o mouse"
            : "Cor final do degradê"
        }
        value={hover ? design.hoverGradient : design.buttonGradient}
        fallback="#463385"
        change={(value) =>
          apply({ [hover ? "hoverGradient" : "buttonGradient"]: value })
        }
        reset={() =>
          apply({ [hover ? "hoverGradient" : "buttonGradient"]: undefined })
        }
      />
      <NumericStyle
        label={hover ? "Sombra ao passar o mouse" : "Sombra da caixa"}
        min={0}
        max={40}
        fallback={0}
        value={hover ? design.hoverShadow : design.buttonShadow}
        change={(n) => apply({ [hover ? "hoverShadow" : "buttonShadow"]: n })}
      />
    </>
  );
  const reviewStyles = (part: "reviewText" | "reviewName" | "reviewTitle") =>
    textStyles(design[part] ?? {}, (patch) => {
      const next = { ...b[key]?.[part], ...patch };
      for (const prop of Object.keys(next) as (keyof Typography)[])
        if (next[prop] === undefined) delete next[prop];
      apply({ [part]: Object.keys(next).length ? next : undefined });
    });
  const alignment = (
    <AlignmentInput
      justify={b.type !== "button" && !testimonial}
      mark={mark("textAlign")}
      label={
        b.type === "button" ? "Texto dentro do botão" : "Alinhamento do texto"
      }
      value={design.textAlign}
      onChange={(textAlign) => apply({ textAlign })}
    />
  );
  return (
    <>
      <h3>{names[b.type]}</h3>
      <div className={styles.tabs}>
        {(b.type === "anchor"
          ? ["Conteúdo"]
          : ["Conteúdo", "Estilo", "Avançado"]
        ).map((t) => (
          <button
            type="button"
            aria-pressed={tab === t}
            key={t}
            onClick={() => setTab(t)}
          >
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
          {!["spacer", "divider", "anchor"].includes(b.type) && (
            <label>
              {b.type === "image"
                ? "Texto alternativo"
                : b.type === "list"
                  ? "Um item por linha"
                  : b.type === "button"
                    ? "Texto do botão"
                    : "Conteúdo"}
              <textarea
                value={b.text}
                onChange={(e) => change({ text: e.target.value })}
              />
            </label>
          )}
          {b.type === "anchor" && (
            <label>
              Nome da âncora
              <input
                placeholder="servicos"
                maxLength={80}
                value={b.anchorName ?? ""}
                onChange={(e) =>
                  change({
                    anchorName: e.target.value.replace(/[^A-Za-z0-9_-]/g, ""),
                  })
                }
              />
              <small>
                Comece com uma letra. Use letras, números, hífen ou sublinhado.
              </small>
            </label>
          )}
          {b.type === "button" && (
            <ButtonSettings
              block={b}
              anchors={anchors}
              change={change}
              clientId={clientId}
            />
          )}
          {revisable && (
            <TextRevision
              clientId={clientId}
              text={b.text}
              elementType={b.type}
              apply={(text) => change({ text })}
            />
          )}
          {testimonial && (
            <>
              <ImageField
                label="Foto da pessoa"
                upload={uploadImage}
                value={review.photo}
                change={(photo) => reviewChange({ photo })}
              />
              {(["name", "title", "date", "source"] as const).map((prop, i) => (
                <label key={prop}>
                  {
                    ["Nome", "Título ou cargo", "Data", "Origem da avaliação"][
                      i
                    ]
                  }
                  <input
                    type={prop === "date" ? "date" : "text"}
                    maxLength={
                      prop === "source" ? 40 : prop === "name" ? 120 : 140
                    }
                    value={review[prop]}
                    onChange={(e) => reviewChange({ [prop]: e.target.value })}
                  />
                </label>
              ))}
              <label>
                Link do depoimento
                <input
                  type="url"
                  value={b.url}
                  onChange={(e) => change({ url: e.target.value })}
                />
              </label>
              <label>
                Avaliação
                <select
                  value={review.rating}
                  onChange={(e) =>
                    reviewChange({ rating: Number(e.target.value) })
                  }
                >
                  {[0, 1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n === 0 ? "Ocultar estrelas" : n + " de 5"}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {b.type === "image" && (
            <ImageField
              label="Imagem do elemento"
              value={b.url}
              upload={uploadImage}
              change={(url) => change({ url })}
            />
          )}
          {b.icon && (
            <NumericStyle
              label="Espaçamento do ícone"
              min={0}
              max={48}
              fallback={8}
              value={design.buttonGap}
              change={(buttonGap) => apply({ buttonGap })}
            />
          )}
          {b.type === "video" && (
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
          {tab === "Estilo" ? (
            <StyleSections
              key={tab}
              sections={
                testimonial
                  ? [
                      {
                        label: "Conteúdo",
                        content: (
                          <>
                            {reviewStyles("reviewText")}
                            {alignment}
                            {color("starColor", "Cor das estrelas", "#e99700")}
                          </>
                        ),
                      },
                      {
                        label: "Imagem",
                        content: (
                          <>
                            <NumericStyle
                              label="Tamanho da foto"
                              min={24}
                              max={180}
                              fallback={44}
                              value={design.avatarSize}
                              change={(avatarSize) => apply({ avatarSize })}
                            />
                            <label>
                              Posição da foto
                              <select
                                value={design.avatarPosition ?? "side"}
                                onChange={(e) =>
                                  apply({
                                    avatarPosition: e.target.value as
                                      "side" | "top",
                                  })
                                }
                              >
                                <option value="side">Ao lado do nome</option>
                                <option value="top">Acima do nome</option>
                              </select>
                            </label>
                            <label>
                              Borda da foto
                              <select
                                value={design.avatarBorder ?? "none"}
                                onChange={(e) =>
                                  apply({
                                    avatarBorder: e.target
                                      .value as typeof design.avatarBorder,
                                  })
                                }
                              >
                                {["none", "solid", "dashed", "dotted"].map(
                                  (v, i) => (
                                    <option key={v} value={v}>
                                      {
                                        [
                                          "Sem borda",
                                          "Sólida",
                                          "Tracejada",
                                          "Pontilhada",
                                        ][i]
                                      }
                                    </option>
                                  ),
                                )}
                              </select>
                            </label>
                            {color(
                              "avatarColor",
                              "Cor da borda da foto",
                              "#d9d4e7",
                            )}
                            <SpacingControl
                              title="Raio da foto"
                              min={0}
                              value={design.avatarRadius}
                              onChange={(avatarRadius) =>
                                apply({ avatarRadius })
                              }
                            />
                          </>
                        ),
                      },
                      { label: "Nome", content: reviewStyles("reviewName") },
                      { label: "Título", content: reviewStyles("reviewTitle") },
                      {
                        label: "Cartão",
                        content: (
                          <>
                            {color("fill", "Cor de fundo", "#ffffff")}
                            {color("borderColor", "Cor da borda", "#ded9e8")}
                            {corners}
                          </>
                        ),
                      },
                    ]
                  : [
                      ...(textElement
                        ? [
                            {
                              label: "Texto",
                              content: (
                                <>
                                  {textStyles(design, apply, true)}
                                  {buttonAppearance}
                                  {alignment}
                                </>
                              ),
                            },
                          ]
                        : []),
                      ...(b.type === "image"
                        ? [
                            {
                              label: "Enquadramento",
                              content: (
                                <ImageDisplayControls
                                  element
                                  value={design.imageDisplay}
                                  change={(patch) =>
                                    apply({
                                      imageDisplay: {
                                        ...b[key]?.imageDisplay,
                                        ...patch,
                                      },
                                    })
                                  }
                                />
                              ),
                            },
                          ]
                        : []),
                      {
                        label: "Aparência",
                        content: (
                          <>
                            {color("fill", "Cor de fundo", "#ffffff")}
                            {b.type === "divider" &&
                              color("ink", "Cor do divisor", "#202633")}
                            {b.type === "button" && (
                              <>
                                <label>
                                  Tipo de borda
                                  <select
                                    value={design.buttonBorder ?? "none"}
                                    onChange={(e) =>
                                      apply({
                                        buttonBorder: e.target
                                          .value as typeof design.buttonBorder,
                                      })
                                    }
                                  >
                                    <option value="none">Sem borda</option>
                                    <option value="solid">Sólida</option>
                                    <option value="dashed">Tracejada</option>
                                    <option value="dotted">Pontilhada</option>
                                  </select>
                                </label>
                                {color(
                                  "borderColor",
                                  "Cor da borda",
                                  "#5943aa",
                                )}
                                <NumericStyle
                                  label="Espessura da borda"
                                  min={0}
                                  max={16}
                                  fallback={1}
                                  value={design.buttonBorderWidth}
                                  change={(buttonBorderWidth) =>
                                    apply({ buttonBorderWidth })
                                  }
                                />
                                <SpacingControl
                                  title="Cantos da borda"
                                  min={0}
                                  value={design.buttonRadius}
                                  onChange={(buttonRadius) =>
                                    apply({ buttonRadius })
                                  }
                                />
                              </>
                            )}
                            {corners}
                            {b.type === "spacer" && (
                              <NumericStyle
                                label="Altura"
                                min={10}
                                max={120}
                                fallback={32}
                                value={design.size}
                                change={(size) => apply({ size })}
                              />
                            )}
                          </>
                        ),
                      },
                    ]
              }
            />
          ) : (
            <StyleSections
              key={tab}
              sections={[
                {
                  label: "Layout",
                  content: (
                    <>
                      <SpacingControl
                        mark={mark("padding")}
                        title="Padding"
                        min={-1000}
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
                      {position}
                    </>
                  ),
                },
              ]}
            />
          )}
          <button type="button" onClick={() => change({ [key]: undefined })}>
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
