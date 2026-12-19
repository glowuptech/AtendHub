import { LandingMenu } from "./header-view";
import { BackgroundMotion } from "./background-motion";
import {
  backdropStyle,
  getBackground,
  hoverBackgroundVars,
} from "./background-style";
import {
  cssImage,
  imagePosition,
  imageSize,
  type ImageDisplay,
} from "./background-model";
import { ButtonIcon } from "./button-icons";
import { anchorPattern, type Destination } from "./button-targets";
import { responsiveStyles } from "./responsive";
import { contractedMargin, renderedPadding, resolveSpacing } from "./spacing";
import { isPublicLink } from "@/features/client-links/model";
import { fontInfo } from "./fonts";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { profileFontFamily } from "@/lib/profile-fonts";
import {
  mobileDesign,
  anchorsOn,
  buttonHref,
  designFonts,
  emptyReview,
  allSections,
  type Section,
  type PageData,
  type Block,
} from "./model";
import styles from "./page.module.css";

function elementStyle(d: Block["design"], type: Block["type"]): CSSProperties {
  const padding = resolveSpacing(d?.padding);
  const margin = d?.margin;
  return {
    height: type === "spacer" ? (d?.size ?? 32) : undefined,
    fontFamily: d?.font ? fontInfo(d?.font)?.family : undefined,
    fontSize: d?.size,
    letterSpacing: d?.letterSpacing,
    lineHeight: d?.lineHeight,
    wordSpacing: d?.wordSpacing,
    textTransform: d?.textTransform,
    fontStyle: d?.fontStyle,
    textDecoration: d?.textDecoration,
    textShadow:
      d?.shadowBlur || d?.shadowX || d?.shadowY
        ? (d.shadowX ?? 0) +
          "px " +
          (d.shadowY ?? 1) +
          "px " +
          (d.shadowBlur ?? 0) +
          "px " +
          (d.shadowColor ?? "#000000")
        : "none",
    color: d?.ink,
    backgroundColor: d?.fill,
    textAlign: d?.textAlign,
    paddingTop: renderedPadding(padding.top),
    paddingRight: renderedPadding(padding.right),
    paddingBottom: renderedPadding(padding.bottom),
    paddingLeft: renderedPadding(padding.left),
    marginTop: contractedMargin(padding.top, margin?.top),
    marginRight: contractedMargin(padding.right, margin?.right),
    marginBottom: contractedMargin(padding.bottom, margin?.bottom),
    marginLeft: contractedMargin(padding.left, margin?.left),
    borderRadius: type === "button" ? undefined : d?.radius,
    fontWeight: d?.weight,
  };
}
function buttonStyle(d: Block["design"]): CSSProperties {
  const corners = d?.buttonRadius;
  const from = d?.fill ?? "var(--accent)";
  const hoverFrom = d?.hoverFill ?? from;
  const shadow = (n?: number) =>
    n ? "0 3px " + n + "px rgb(28 18 52 / 24%)" : "none";
  return {
    borderStyle: d?.buttonBorder,
    borderWidth:
      d?.buttonBorder && d.buttonBorder !== "none"
        ? (d.buttonBorderWidth ?? 1)
        : undefined,
    borderColor: d?.borderColor,
    borderTopLeftRadius: corners?.top ?? d?.radius,
    borderTopRightRadius: corners?.right ?? d?.radius,
    borderBottomRightRadius: corners?.bottom ?? d?.radius,
    borderBottomLeftRadius: corners?.left ?? d?.radius,
    backgroundImage: d?.buttonGradient
      ? "linear-gradient(120deg, " + from + ", " + d.buttonGradient + ")"
      : "none",
    boxShadow: shadow(d?.buttonShadow),
    "--lp-icon-gap": (d?.buttonGap ?? 8) + "px",
    "--lp-hover-gradient":
      (d?.hoverGradient ?? (!d?.hoverFill ? d?.buttonGradient : undefined))
        ? "linear-gradient(120deg, " +
          hoverFrom +
          ", " +
          (d?.hoverGradient ?? d?.buttonGradient) +
          ")"
        : "none",
    "--lp-hover-shadow": shadow(d?.hoverShadow ?? d?.buttonShadow),
    "--lp-hover-border":
      d?.hoverBorderColor ?? d?.borderColor ?? "currentColor",
  } as CSSProperties;
}

function content(
  b: Block,
  preview: boolean,
  rules: string[],
  href?: string,
  anchorPreview = false,
) {
  const base = elementStyle(b.design, b.type);
  const phoneDesign = mobileDesign(b);
  const mobile = elementStyle(phoneDesign, b.type);
  const desktopPadding = resolveSpacing(b.design?.padding);
  const phonePadding = resolveSpacing(phoneDesign.padding);
  const contractsText =
    (b.type === "text" ||
      b.type === "list" ||
      b.type === "price" ||
      b.type === "h1" ||
      b.type === "h2" ||
      b.type === "h3") &&
    [desktopPadding, phonePadding].some(
      ({ left, right }) => (left ?? 0) < 0 || (right ?? 0) < 0,
    );
  // Give the text a narrower line box while retaining its natural width as the
  // reference. A negative horizontal margin alone lets the text escape its box.
  function narrowText(
    style: CSSProperties,
    padding: typeof desktopPadding,
    margin: NonNullable<Block["design"]>["margin"],
  ) {
    const left = Math.max(0, -(padding.left ?? 0));
    const right = Math.max(0, -(padding.right ?? 0));
    const reduction =
      left + right + Math.max(0, margin?.left ?? 0) +
      Math.max(0, margin?.right ?? 0);
    return {
      ...style,
      marginLeft: margin?.left ?? 0,
      marginRight: margin?.right ?? 0,
      maxWidth: `max(min(100%, 1em), calc(100% - ${reduction}px))`,
      left: `min(${left}px, max(0px, calc(100% - 1em)))`,
    };
  }
  const frame = (node: ReactNode) =>
    contractsText ? <div className={styles.textFrame}>{node}</div> : node;
  const hoverInk = !!(b.design?.hoverInk || phoneDesign.hoverInk);
  const hoverFill = !!(b.design?.hoverFill || phoneDesign.hoverFill);
  const hoverClass = [
    hoverInk ? styles.hoverInk : "",
    hoverFill ? styles.hoverFill : "",
  ].join(" ");
  const withHover = (style: CSSProperties, d: Block["design"]) =>
    ({
      ...style,
      "--lp-hover-ink":
        d?.hoverInk ?? d?.ink ?? (b.type === "button" ? "white" : "inherit"),
      "--lp-hover-fill":
        d?.hoverFill ??
        d?.fill ??
        (b.type === "button" ? "var(--accent)" : "transparent"),
    }) as CSSProperties;
  const styledBase =
    b.type === "button"
      ? { ...base, ...buttonStyle(b.design) }
      : contractsText
        ? narrowText(base, desktopPadding, b.design?.margin)
        : base;
  const styledMobile =
    b.type === "button"
      ? { ...mobile, ...buttonStyle(phoneDesign) }
      : contractsText
        ? narrowText(mobile, phonePadding, phoneDesign.margin)
        : mobile;
  const attrs = responsiveStyles(
    b.id,
    hoverInk || hoverFill ? withHover(styledBase, b.design) : styledBase,
    hoverInk || hoverFill ? withHover(styledMobile, phoneDesign) : styledMobile,
    rules,
  );
  const listAttrs = responsiveStyles(
    b.id + "-li",
    { lineHeight: base.lineHeight },
    { lineHeight: mobile.lineHeight },
    rules,
  );
  switch (b.type) {
    case "testimonial": {
      const review = b.review ?? emptyReview;
      const card = (design: Block["design"], style: CSSProperties) => ({
        ...style,
        borderColor: design?.borderColor ?? "#ded9e8",
        maxWidth: design?.buttonWidth ? "100%" : 420,
      });
      const image = (design: Block["design"]) => {
        const radius = design?.avatarRadius;
        return {
          width: design?.avatarSize ?? 44,
          height: design?.avatarSize ?? 44,
          borderTopLeftRadius: radius?.top ?? 24,
          borderTopRightRadius: radius?.right ?? 24,
          borderBottomRightRadius: radius?.bottom ?? 24,
          borderBottomLeftRadius: radius?.left ?? 24,
          borderStyle: design?.avatarBorder ?? "none",
          borderColor: design?.avatarColor ?? "#d9d4e7",
        };
      };
      const part = (key: "reviewText" | "reviewName" | "reviewTitle") =>
        responsiveStyles(
          b.id + key,
          elementStyle(b.design?.[key], "text"),
          elementStyle(phoneDesign[key], "text"),
          rules,
        );
      const head = (design: Block["design"]): CSSProperties => ({
        flexDirection: design?.avatarPosition === "top" ? "column" : "row",
        alignItems:
          design?.avatarPosition === "top"
            ? {
                left: "flex-start",
                center: "center",
                right: "flex-end",
                justify: "flex-start",
              }[design.textAlign ?? "left"]
            : "center",
      });
      const date =
        review.date && /^\d{4}-\d{2}-\d{2}$/.test(review.date)
          ? review.date.split("-").reverse().join("/")
          : "";
      return (
        <blockquote
          className={styles.testimonial}
          {...responsiveStyles(
            b.id + "-review",
            card(b.design, base),
            card(phoneDesign, mobile),
            rules,
          )}
        >
          {(review.photo ||
            review.name ||
            review.title ||
            date ||
            review.source) && (
            <div
              className={styles.reviewHeader}
              {...responsiveStyles(
                b.id + "-head",
                head(b.design),
                head(phoneDesign),
                rules,
              )}
            >
              {isPublicLink(review.photo) && (
                <img
                  alt=""
                  loading="lazy"
                  src={review.photo}
                  {...responsiveStyles(
                    b.id + "-avatar",
                    image(b.design),
                    image(phoneDesign),
                    rules,
                  )}
                />
              )}
              <div className={styles.reviewIdentity}>
                {review.name && (
                  <strong {...part("reviewName")}>{review.name}</strong>
                )}
                {review.title && (
                  <span {...part("reviewTitle")}>{review.title}</span>
                )}
                {date && <time dateTime={review.date}>{date}</time>}
              </div>
              {review.source &&
                (isPublicLink(b.url) && !preview ? (
                  <a href={b.url}>{review.source}</a>
                ) : (
                  <span>{review.source}</span>
                ))}
            </div>
          )}
          {review.rating > 0 && (
            <span
              className={styles.reviewStars}
              aria-label={review.rating + " de 5 estrelas"}
              {...responsiveStyles(
                b.id + "-rating",
                { color: b.design?.starColor ?? "#bc7300" },
                { color: phoneDesign.starColor ?? "#bc7300" },
                rules,
              )}
            >
              {"★".repeat(review.rating)}
              {"☆".repeat(5 - review.rating)}
            </span>
          )}
          {b.text && <p {...part("reviewText")}>{b.text}</p>}
          {!review.source && isPublicLink(b.url) && !preview && (
            <a href={b.url}>Ver depoimento original</a>
          )}
        </blockquote>
      );
    }
    case "h1":
    case "h2":
    case "h3": {
      const Tag = b.type;
      return frame(
        <Tag className={hoverClass} {...attrs}>
          {b.text}
        </Tag>,
      );
    }
    case "list":
      return frame(
        <ul {...attrs}>
          {b.text
            .split("\n")
            .filter(Boolean)
            .map((line, i) => (
              <li key={i} {...listAttrs}>
                {line}
              </li>
            ))}
        </ul>,
      );
    case "anchor":
      return b.anchorName && anchorPattern.test(b.anchorName) ? (
        <span
          id={b.anchorName}
          className={styles.anchorMarker}
          aria-hidden="true"
        />
      ) : null;
    case "button": {
      const local = href?.startsWith("#");
      const showHref = !preview || (local && anchorPreview);
      const newTab = showHref && href && !local && b.newTab;
      return (
        <a
          {...attrs}
          className={styles.cta + " " + styles.buttonStates + " " + hoverClass}
          href={showHref ? href : undefined}
          target={newTab ? "_blank" : undefined}
          rel={newTab ? "noopener noreferrer" : undefined}
          data-lp-event={b.event}
        >
          {b.icon ? (
            <span
              className={styles.iconCaption}
              data-icon-side={b.iconSide ?? "left"}
            >
              <ButtonIcon name={b.icon} />
              {b.text}
            </span>
          ) : (
            b.text
          )}
        </a>
      );
    }
    case "image": {
      if (!isPublicLink(b.url)) return null;
      if (!b.design?.imageDisplay && !phoneDesign.imageDisplay)
        return <img {...attrs} src={b.url} alt={b.text} loading="lazy" />;
      const displayStyle = (display?: ImageDisplay): CSSProperties =>
        ({
          backgroundImage: cssImage(b.url),
          backgroundPosition: imagePosition(display),
          backgroundSize: imageSize(display),
          backgroundRepeat: display?.repeat ?? "no-repeat",
          aspectRatio: display?.ratio ?? "auto",
          "--lp-image-flow":
            display?.ratio && display.ratio !== "auto" ? "absolute" : "static",
          maxWidth:
            display?.resolution && display.resolution !== "original"
              ? Number(display.resolution)
              : "100%",
        }) as CSSProperties;
      return (
        <div
          className={styles.fittedImage}
          role={b.text ? "img" : undefined}
          aria-label={b.text || undefined}
          {...responsiveStyles(
            b.id + "-image",
            { ...base, ...displayStyle(b.design?.imageDisplay) },
            { ...mobile, ...displayStyle(phoneDesign.imageDisplay) },
            rules,
          )}
        >
          <img src={b.url} alt="" aria-hidden="true" loading="lazy" />
        </div>
      );
    }
    case "video":
      return isPublicLink(b.url) ? (
        <video
          {...attrs}
          src={b.url}
          controls
          preload="none"
          aria-label={b.text}
        />
      ) : null;
    case "price":
      return frame(
        <strong {...attrs} className={styles.price}>
          {b.text}
        </strong>,
      );
    case "divider":
      return <hr {...attrs} />;
    case "spacer":
      return <div {...attrs} />;
    default:
      return frame(
        <p className={hoverClass} {...attrs}>
          {b.text}
        </p>,
      );
  }
}
export function LandingView({
  page,
  destinations = [],
  mobile,
  preview = false,
  renderBlock,
  renderSectionTools,
  renderColumnTools,
}: {
  page: PageData;
  destinations?: Destination[];
  mobile?: boolean;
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
  const anchors = new Map(
    anchorsOn(page).map((b) => [b.id, b.anchorName ?? ""]),
  );
  const links = new Map(destinations.map((d) => [d.kind + ":" + d.id, d.href]));
  const families = new Set(
    sections
      .flatMap((s) => s.columns.flat())
      .flatMap((b) => [
        ...designFonts(b.design),
        ...designFonts(b.mobileDesign),
      ])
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
  const rules: string[] = [];
  const desktopRules: string[] = [];
  function renderSection(s: Section, sectionIndex: number): ReactNode {
    const small = { ...s, ...s.mobileStyle };
    const desktopBackground = getBackground(s, false)!;
    const phoneBackground = getBackground(s, true)!;
    const desktopHover = getBackground(s, false, true);
    const phoneHover = getBackground(s, true, true);
    const animated = [
      desktopBackground,
      phoneBackground,
      desktopHover,
      phoneHover,
    ].some(
      (bg) => bg && (bg.mouse || bg.type === "video" || bg.type === "slides"),
    );
    const sectionStyle = (v: Section) =>
      ({
        color: v.color,
        paddingBlock: renderedPadding(v.padding),
        marginTop: contractedMargin(v.padding, v.margin?.top),
        marginBottom: contractedMargin(v.padding, v.margin?.bottom),
        marginLeft: v.margin?.left,
        marginRight: v.margin?.right,
        "--lp-element-gap": (v.elementGap ?? 16) + "px",
        "--lp-column-gap": (v.columnGap ?? 28) + "px",
        textAlign: v.align,
        "--items": { left: "start", center: "center", right: "end" }[v.align],
      }) as CSSProperties;
    const sectionAttrs = responsiveStyles(
      s.id,
      {
        ...sectionStyle(s),
        ...backdropStyle(desktopBackground),
        ...hoverBackgroundVars(desktopHover),
      },
      {
        ...sectionStyle(small),
        ...backdropStyle(phoneBackground),
        ...hoverBackgroundVars(phoneHover),
      },
      rules,
    );
    if (s.hideDesktop)
      desktopRules.push(
        `:is([data-visibility="${s.id}"],[data-lp-widget]:has(>[data-visibility="${s.id}"])){display:none!important}`,
      );
    if (s.hideMobile)
      rules.push(
        `:is([data-visibility="${s.id}"],[data-lp-widget]:has(>[data-visibility="${s.id}"])){display:none!important}`,
      );
    const tracks = (layout: string) =>
      layout
        .split(" ")
        .map((n) => "minmax(0," + n + "fr)")
        .join(" ");
    const rowStyle = {
      maxWidth: s.width,
      "--tracks": tracks(s.layout),
    } as CSSProperties;
    const rowMobile: CSSProperties = { maxWidth: small.width };
    if (s.mobileStyle?.layout || s.mobileStyle?.reverseMobile !== undefined) {
      rowMobile.display =
        small.reverseMobile &&
        (!s.mobileStyle?.layout || s.mobileStyle.layout === "1")
          ? "flex"
          : "grid";
      rowMobile.flexDirection = "column-reverse";
      rowMobile.gridTemplateColumns = tracks(s.mobileStyle?.layout ?? "1");
    }
    return (
      <section
        className={styles.backdropSection}
        data-lp-section={renderSectionTools ? s.id : undefined}
        data-visibility={s.id}
        key={s.id}
        {...sectionAttrs}
      >
        {(desktopHover || phoneHover) && (
          <div className={styles.backgroundHover} aria-hidden="true" />
        )}
        {animated && (
          <BackgroundMotion
            desktop={desktopBackground}
            phone={phoneBackground}
            desktopHover={desktopHover}
            phoneHover={phoneHover}
            previewPhone={preview ? !!mobile : undefined}
          />
        )}
        {renderSectionTools?.(sectionIndex)}
        <div
          className={styles.row + " " + styles.backdropContent}
          data-reverse={s.reverseMobile}
          data-empty-row={
            renderColumnTools && s.columns.every((col) => !col.length)
              ? "true"
              : undefined
          }
          {...responsiveStyles(s.id + "-row", rowStyle, rowMobile, rules)}
        >
          {s.columns.map((col, i) => (
            <div
              data-lp-column={renderColumnTools ? i : undefined}
              className={styles.column}
              data-empty={
                renderColumnTools && col.length === 0 ? "true" : undefined
              }
              key={i}
            >
              {col.map((b, index) => {
                const node =
                  b.type === "group"
                    ? renderSection(b.inner, sections.indexOf(b.inner))
                    : content(
                        b,
                        preview,
                        rules,
                        b.type === "button"
                          ? buttonHref(b, anchors, links)
                          : undefined,
                        !renderBlock,
                      );
                const rendered = renderBlock
                  ? renderBlock(b, sectionIndex, i, index, node)
                  : node;
                const design = b.design;
                if (
                  !b.mobileDesign?.textAlign &&
                  !design?.textAlign &&
                  !(
                    (b.type === "button" || b.type === "testimonial") &&
                    (design?.buttonPosition ||
                      design?.buttonWidth ||
                      b.mobileDesign?.buttonPosition ||
                      b.mobileDesign?.buttonWidth)
                  )
                )
                  return <Fragment key={b.id}>{rendered}</Fragment>;
                const button = b.type === "button" || b.type === "testimonial";
                return (
                  <div
                    key={b.id}
                    className={styles.alignedBlock}
                    {...responsiveStyles(
                      b.id + "-align",
                      {
                        justifySelf: button
                          ? design?.buttonPosition
                          : "stretch",
                        width:
                          button && design?.buttonWidth
                            ? design.buttonWidth + "%"
                            : undefined,
                      },
                      {
                        justifySelf: button
                          ? b.mobileDesign?.buttonPosition
                          : undefined,
                        width:
                          button && b.mobileDesign?.buttonWidth
                            ? b.mobileDesign.buttonWidth + "%"
                            : undefined,
                      },
                      rules,
                    )}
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
  const theme = responsiveStyles(
    "theme",
    {
      "--accent": page.accent,
      fontFamily: profileFontFamily(page.font),
    } as CSSProperties,
    {
      "--accent": page.mobileTheme?.accent,
      fontFamily: page.mobileTheme?.font
        ? profileFontFamily(page.mobileTheme.font)
        : undefined,
    } as CSSProperties,
    rules,
  );
  const nodes = page.sections.map(renderSection);
  const css = preview
    ? (mobile ? rules : desktopRules).join("")
    : `@media(max-width:600px){${rules.join("")}}@media(width > 600px){${desktopRules.join("")}}`;
  const header = page.header;
  const resolveHeaderLink = (
    item: NonNullable<typeof header>["items"][number],
  ) => {
    const href = buttonHref(item, anchors, links);
    return {
      item,
      href:
        preview && (!href?.startsWith("#") || !!renderBlock) ? undefined : href,
    };
  };
  const landingStyle = {
    ...theme.style,
    "--lp-anchor-offset": header?.sticky ? header.height + 12 + "px" : "16px",
  } as CSSProperties;
  return (
    <div className={styles.landing} {...theme} style={landingStyle}>
      {faces && <style>{faces}</style>}
      {css && <style>{css}</style>}
      {header && (
        <LandingMenu
          header={header}
          links={header.items.map(resolveHeaderLink)}
          cta={header.cta ? resolveHeaderLink(header.cta) : undefined}
          mobile={preview ? !!mobile : undefined}
        />
      )}
      {nodes}
    </div>
  );
}
