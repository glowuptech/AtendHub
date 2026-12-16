import type { CSSProperties } from "react";
import { profileFontFamily } from "@/lib/profile-fonts";
import type { PageData, Block } from "./model";
import styles from "./page.module.css";

function Content({ block: b, preview }: { block: Block; preview: boolean }) {
  switch (b.type) {
    case "h1":
    case "h2":
    case "h3": {
      const Tag = b.type;
      return <Tag>{b.text}</Tag>;
    }
    case "list":
      return (
        <ul>
          {b.text
            .split("\n")
            .filter(Boolean)
            .map((line, i) => (
              <li key={i}>{line}</li>
            ))}
        </ul>
      );
    case "button":
      return (
        <a
          className={styles.cta}
          href={preview ? undefined : b.url}
          data-lp-event={b.event}
        >
          {b.text}
        </a>
      );
    case "image":
      return b.url ? <img src={b.url} alt={b.text} loading="lazy" /> : null;
    case "video":
      return b.url ? (
        <video src={b.url} controls preload="none" aria-label={b.text} />
      ) : null;
    case "price":
      return <strong className={styles.price}>{b.text}</strong>;
    case "divider":
      return <hr />;
    case "spacer":
      return <div style={{ height: 32 }} />;
    default:
      return <p>{b.text}</p>;
  }
}
export function LandingView({
  page,
  preview = false,
  onSelect,
}: {
  page: PageData;
  preview?: boolean;
  onSelect?: (id: string) => void;
}) {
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
      {page.sections.map((s) => (
        <section
          key={s.id}
          style={
            {
              background: s.background,
              color: s.color,
              paddingBlock: s.padding,
              textAlign: s.align,
              "--items": { left: "start", center: "center", right: "end" }[
                s.align
              ],
            } as CSSProperties
          }
        >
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
              <div className={styles.column} key={i}>
                {col.map((b) =>
                  preview ? (
                    <div
                      className={styles.editable}
                      key={b.id}
                      onClick={() => onSelect?.(b.id)}
                    >
                      <Content block={b} preview />
                    </div>
                  ) : (
                    <Content key={b.id} block={b} preview={false} />
                  ),
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
