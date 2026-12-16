import { resolveSpacing } from "./spacing";
import { isPublicLink } from "@/features/client-links/model";
import { fontInfo } from "./fonts";
import type { CSSProperties, ReactNode } from "react";
import { profileFontFamily } from "@/lib/profile-fonts";
import { allSections, type Section, type PageData, type Block } from "./model";
import styles from "./page.module.css";

function Content({ block: b, preview }: { block: Block; preview: boolean }) {
  const d = b.design;
  const padding = resolveSpacing(d?.padding);
  const margin = d?.margin;
  const style: CSSProperties | undefined = d && {
    fontFamily: d.font ? fontInfo(d.font)?.family : undefined,
    fontSize: d.size,
    letterSpacing: d.letterSpacing,
    lineHeight: d.lineHeight,
    color: d.ink,
    backgroundColor: d.fill,
    textAlign: d.textAlign,
    paddingTop: padding.top,
    paddingRight: padding.right,
    paddingBottom: padding.bottom,
    paddingLeft: padding.left,
    marginTop: margin?.top,
    marginRight: margin?.right,
    marginBottom: margin?.bottom,
    marginLeft: margin?.left,
    borderRadius: d.radius,
    fontWeight: d.weight,
  };
  switch (b.type) {
    case "h1":
    case "h2":
    case "h3": {
      const Tag = b.type;
      return <Tag style={style}>{b.text}</Tag>;
    }
    case "list":
      return (
        <ul style={style}>
          {b.text
            .split("\n")
            .filter(Boolean)
            .map((line, i) => (
              <li key={i} style={{ lineHeight: d?.lineHeight }}>
                {line}
              </li>
            ))}
        </ul>
      );
    case "button":
      return (
        <a
          style={style}
          className={styles.cta}
          href={preview ? undefined : b.url}
          data-lp-event={b.event}
        >
          {b.text}
        </a>
      );
    case "image":
      return isPublicLink(b.url) ? (
        <img style={style} src={b.url} alt={b.text} loading="lazy" />
      ) : null;
    case "video":
      return isPublicLink(b.url) ? (
        <video
          style={style}
          src={b.url}
          controls
          preload="none"
          aria-label={b.text}
        />
      ) : null;
    case "price":
      return (
        <strong style={style} className={styles.price}>
          {b.text}
        </strong>
      );
    case "divider":
      return <hr style={style} />;
    case "spacer":
      return <div style={{ height: d?.size ?? 32, ...style }} />;
    default:
      return <p style={style}>{b.text}</p>;
  }
}
export function LandingView({
  page,
  preview = false,
  renderBlock,
  renderSectionTools,
  renderColumnTools,
}: {
  page: PageData;
  preview?: boolean;
  renderSectionTools?: (i: number) => ReactNode;
  renderBlock?: (
    b: Block,
    section: number,
    column: number,
    index: number,
    content: ReactNode,
  ) => ReactNode;
  renderColumnTools?: (section: number, column: number) => ReactNode;
}) {
  const sections = allSections(page);
  const families = new Set(
    sections
      .flatMap((s) => s.columns.flat())
      .map((b) => b.design?.font)
      .filter((f): f is string => !!f),
  );
  const faces = Array.from(families)
    .map((k) => fontInfo(k))
    .filter((f) => !!f)
    .map(
      (f) =>
        `@font-face{font-family:"${f.family}";src:url("${f.url}");font-display:swap;${f.variable ? "font-weight:100 900;" : ""}}`,
    )
    .join("\n");
  function renderSection(s: Section, sectionIndex: number): ReactNode {
    return (
      <section
        data-lp-section={renderSectionTools ? s.id : undefined}
        key={s.id}
        style={
          {
            backgroundColor: s.background,
            backgroundImage:
              s.photo && /^https:\/\//i.test(s.photo)
                ? `linear-gradient(rgb(0 0 0 / ${s.shade ?? 35}%),rgb(0 0 0 / ${s.shade ?? 35}%)),url(${JSON.stringify(s.photo)})`
                : undefined,
            backgroundSize: "cover",
            backgroundPosition: "center",
            color: s.color,
            paddingBlock: s.padding,
            textAlign: s.align,
            "--items": { left: "start", center: "center", right: "end" }[
              s.align
            ],
          } as CSSProperties
        }
      >
        {renderSectionTools?.(sectionIndex)}
        <div
          className={styles.row}
          data-reverse={s.reverseMobile}
          style={
            {
              maxWidth: s.width,
              "--tracks": s.layout
                .split(" ")
                .map((n) => "minmax(0," + n + "fr)")
                .join(" "),
            } as CSSProperties
          }
        >
          {s.columns.map((col, i) => (
            <div
              data-lp-column={renderColumnTools ? i : undefined}
              className={styles.column}
              key={i}
            >
              {col.map((b, index) => {
                const content =
                  b.type === "group" ? (
                    renderSection(b.inner, sections.indexOf(b.inner))
                  ) : (
                    <Content key={b.id} block={b} preview={preview} />
                  );
                const rendered = renderBlock
                  ? renderBlock(b, sectionIndex, i, index, content)
                  : content;
                const design = b.design;
                if (
                  !design?.textAlign &&
                  !(
                    b.type === "button" &&
                    (design?.buttonPosition || design?.buttonWidth)
                  )
                )
                  return rendered;
                const button = b.type === "button";
                return (
                  <div
                    key={b.id}
                    className={styles.alignedBlock}
                    style={{
                      justifySelf: button ? design.buttonPosition : "stretch",
                      width:
                        button && design.buttonWidth
                          ? `${design.buttonWidth}%`
                          : undefined,
                    }}
                  >
                    {rendered}
                  </div>
                );
              })}
              {renderColumnTools?.(sectionIndex, i)}
            </div>
          ))}
        </div>
      </section>
    );
  }
  return (
    <div
      className={styles.landing}
      style={
        {
          "--accent": page.accent,
          fontFamily: profileFontFamily(page.font),
        } as CSSProperties
      }
    >
      {faces && <style>{faces}</style>}
      {page.sections.map(renderSection)}
    </div>
  );
}
