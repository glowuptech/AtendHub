import type { CSSProperties } from "react";
import {
  cssImage,
  imagePosition,
  imageSize,
  type Backdrop,
  type ImageDisplay,
} from "./background-model";
import type { Section } from "./model";

export function getBackground(
  section: Section,
  phone: boolean,
  hover = false,
): Backdrop | undefined {
  const view = phone ? { ...section, ...section.mobileStyle } : section;
  const setting = hover ? view.hoverBackdrop : view.backdrop;
  if (hover && !setting) return;
  return (
    setting ?? {
      type: "classic",
      color: view.background,
      photo: view.photo,
      shade: view.shade,
    }
  );
}
export function mediaPosition(display?: ImageDisplay, mouse?: boolean) {
  const [x, y] = imagePosition(display).split(" ");
  return mouse
    ? `calc(${x} + var(--lp-bg-x, 0px)) calc(${y} + var(--lp-bg-y, 0px))`
    : x + " " + y;
}
export function backdropStyle(config: Backdrop): CSSProperties {
  const { display } = config;
  const image =
    config.type === "slides"
      ? config.lazy === false
        ? config.slides?.[0]
        : undefined
      : config.type === "gradient"
        ? undefined
        : config.photo;
  const hasImage = cssImage(image) !== "none";
  const shade = config.shade ?? 35;
  const overlay = `linear-gradient(rgb(0 0 0 / ${shade}%),rgb(0 0 0 / ${shade}%))`;
  const first =
    (config.color ?? "#ffffff") + " " + (config.startStop ?? 0) + "%";
  const second =
    (config.second ?? "#5943aa") + " " + (config.endStop ?? 100) + "%";
  const position = mediaPosition(display, config.mouse);
  const resolution = display?.resolution;
  return {
    backgroundColor: config.color ?? "transparent",
    backgroundImage:
      config.type === "gradient"
        ? config.gradient === "radial"
          ? `radial-gradient(circle, ${first}, ${second})`
          : `linear-gradient(${config.angle ?? 180}deg, ${first}, ${second})`
        : hasImage
          ? overlay + "," + cssImage(image)
          : "none",
    backgroundSize: hasImage
      ? "100% 100%," +
        (resolution && resolution !== "original" && !display?.fit
          ? resolution + "px auto"
          : imageSize(display))
      : config.mouse
        ? "110% 110%"
        : "cover",
    backgroundPosition: hasImage
      ? "center," + position
      : config.mouse
        ? mediaPosition(undefined, true)
        : "center",
    backgroundRepeat: hasImage
      ? "no-repeat," + (display?.repeat ?? "no-repeat")
      : "no-repeat",
    backgroundAttachment:
      hasImage && display?.fixed ? "scroll,fixed" : "scroll",
  };
}
export function hoverBackgroundVars(config?: Backdrop): CSSProperties {
  if (!config) return { "--lp-hover-display": "none" } as CSSProperties;
  const style = backdropStyle(config);
  return {
    "--lp-hover-display": "block",
    "--lp-hover-background-color": style.backgroundColor,
    "--lp-hover-background-image": style.backgroundImage,
    "--lp-hover-background-size": style.backgroundSize,
    "--lp-hover-background-position": style.backgroundPosition,
    "--lp-hover-background-repeat": style.backgroundRepeat,
    "--lp-hover-background-attachment": style.backgroundAttachment,
  } as CSSProperties;
}
