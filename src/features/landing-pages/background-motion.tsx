"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  cssImage,
  imageSize,
  videoSource,
  type Backdrop,
} from "./background-model";
import { mediaPosition } from "./background-style";
import styles from "./page.module.css";

export function BackgroundMotion({
  desktop,
  phone,
  desktopHover,
  phoneHover,
  previewPhone,
}: {
  desktop: Backdrop;
  phone: Backdrop;
  desktopHover?: Backdrop;
  phoneHover?: Backdrop;
  previewPhone?: boolean;
}) {
  const marker = useRef<HTMLDivElement>(null);
  const [mobile, setMobile] = useState(previewPhone ?? false);
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    const section = marker.current?.parentElement;
    if (!section) return;
    const device = window.matchMedia("(max-width: 600px)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMedia = () => {
      setMobile(previewPhone ?? device.matches);
      setReduced(motion.matches);
    };
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries.some((entry) => entry.isIntersecting)),
      { rootMargin: "120px" },
    );
    observer.observe(section);
    onMedia();
    device.addEventListener("change", onMedia);
    motion.addEventListener("change", onMedia);
    const enter = (event: PointerEvent) => {
      if (event.pointerType !== "touch") setHover(true);
    };
    const leave = () => {
      setHover(false);
      section.style.removeProperty("--lp-bg-x");
      section.style.removeProperty("--lp-bg-y");
    };
    section.addEventListener("pointerenter", enter);
    section.addEventListener("pointerleave", leave);
    return () => {
      observer.disconnect();
      device.removeEventListener("change", onMedia);
      motion.removeEventListener("change", onMedia);
      section.removeEventListener("pointerenter", enter);
      section.removeEventListener("pointerleave", leave);
      section.style.removeProperty("--lp-bg-x");
      section.style.removeProperty("--lp-bg-y");
    };
  }, [previewPhone]);
  const normal = mobile ? phone : desktop;
  const hoverConfig = mobile ? phoneHover : desktopHover;
  const active = hover && hoverConfig ? hoverConfig : normal;
  useEffect(() => {
    const section = marker.current?.parentElement;
    if (!section || !active.mouse || reduced) return;
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const rect = section.getBoundingClientRect();
      section.style.setProperty(
        "--lp-bg-x",
        ((event.clientX - rect.left) / rect.width - 0.5) * 28 + "px",
      );
      section.style.setProperty(
        "--lp-bg-y",
        ((event.clientY - rect.top) / rect.height - 0.5) * 28 + "px",
      );
    };
    section.addEventListener("pointermove", move);
    return () => {
      section.removeEventListener("pointermove", move);
      section.style.removeProperty("--lp-bg-x");
      section.style.removeProperty("--lp-bg-y");
    };
  }, [active.mouse, reduced]);
  return (
    <div ref={marker} className={styles.backgroundMotion} aria-hidden="true">
      {active.type === "slides" && (active.lazy === false || visible) && (
        <Slides
          key={JSON.stringify([
            active.slides,
            active.transition,
            active.interval,
            active.loop,
            hover,
          ])}
          config={active}
          play={visible && !reduced}
        />
      )}
      {active.type === "video" &&
        visible &&
        !reduced &&
        (!mobile || active.playMobile) && (
          <BackgroundVideo
            key={JSON.stringify([
              active.video,
              active.start,
              active.end,
              active.once,
              active.privacy,
              hover,
            ])}
            config={active}
          />
        )}
    </div>
  );
}

function Slides({ config, play }: { config: Backdrop; play: boolean }) {
  const list = config.slides ?? [];
  const [frame, setFrame] = useState({ current: 0, previous: -1 });
  useEffect(() => {
    if (
      !play ||
      list.length < 2 ||
      (config.loop === false && frame.current === list.length - 1)
    )
      return;
    const timer = window.setTimeout(
      () =>
        setFrame(({ current }) => ({
          current: (current + 1) % list.length,
          previous: current,
        })),
      config.interval ?? 5000,
    );
    return () => window.clearTimeout(timer);
  }, [frame.current, list.length, play, config.loop, config.interval]);
  const style = (url: string): CSSProperties =>
    ({
      backgroundImage:
        `linear-gradient(rgb(0 0 0 / ${config.shade ?? 35}%),rgb(0 0 0 / ${config.shade ?? 35}%)),` +
        cssImage(url),
      backgroundPosition:
        "center," + mediaPosition(config.display, config.mouse),
      backgroundSize: "100% 100%," + imageSize(config.display),
      backgroundRepeat: "no-repeat," + (config.display?.repeat ?? "no-repeat"),
      backgroundAttachment: config.display?.fixed ? "scroll,fixed" : "scroll",
      "--lp-slide-duration": (config.interval ?? 5000) + "ms",
    }) as CSSProperties;
  if (!list.length) return null;
  return (
    <>
      {frame.previous >= 0 && (
        <div
          key={"previous-" + frame.current}
          className={styles.backgroundSlide}
          style={style(list[frame.previous])}
        />
      )}
      <div
        key={frame.current}
        className={styles.backgroundSlide}
        style={
          {
            "--lp-slide-time":
              Math.min(config.transitionTime ?? 500, config.interval ?? 5000) +
              "ms",
          } as CSSProperties
        }
        data-transition={
          frame.previous >= 0 ? (config.transition ?? "fade") : undefined
        }
      >
        <div
          className={styles.backgroundSlide}
          data-zoom={play && config.kenBurns ? "true" : undefined}
          style={style(list[frame.current])}
        />
      </div>
    </>
  );
}

function playerMessage(
  data: unknown,
): { event?: string; info?: number; data?: { seconds?: number } } | null {
  try {
    const object: unknown = typeof data === "string" ? JSON.parse(data) : data;
    return object && typeof object === "object" ? object : null;
  } catch {
    return null;
  }
}

function BackgroundVideo({ config }: { config: Backdrop }) {
  const source = videoSource(config.video);
  const frame = useRef<HTMLIFrameElement>(null);
  const [playing, setPlaying] = useState(false);
  const start = config.start ?? 0;
  const end = config.end && config.end > start ? config.end : undefined;
  const provider = source?.kind === "file" ? undefined : source?.kind;
  const youtubeOrigin =
    config.privacy === false
      ? "https://www.youtube.com"
      : "https://www.youtube-nocookie.com";
  useEffect(() => {
    if (provider !== "youtube") return;
    const post = (message: object) =>
      frame.current?.contentWindow?.postMessage(
        JSON.stringify(message),
        youtubeOrigin,
      );
    const command = (func: string, args: unknown[] = []) =>
      post({ event: "command", func, args });
    const onMessage = (event: MessageEvent) => {
      if (
        event.origin !== youtubeOrigin ||
        event.source !== frame.current?.contentWindow
      )
        return;
      const message = playerMessage(event.data);
      if (message?.event === "onReady" || message?.event === "initialDelivery")
        command("addEventListener", ["onStateChange"]);
      if (message?.event === "onStateChange" && message.info === 1)
        setPlaying(true);
      if (message?.event === "onError") setPlaying(false);
      if (
        !config.once &&
        message?.event === "onStateChange" &&
        message.info === 0
      ) {
        command("seekTo", [start, true]);
        command("playVideo");
      }
    };
    const listen = () => post({ event: "listening", id: "lp-video" });
    const iframe = frame.current;
    iframe?.addEventListener("load", listen);
    window.addEventListener("message", onMessage);
    listen();
    return () => {
      iframe?.removeEventListener("load", listen);
      window.removeEventListener("message", onMessage);
    };
  }, [provider, start, config.once, youtubeOrigin]);
  useEffect(() => {
    if (provider !== "vimeo") return;
    const post = (method: string, value?: string | number) =>
      frame.current?.contentWindow?.postMessage(
        { method, value },
        "https://player.vimeo.com",
      );
    const onMessage = (event: MessageEvent) => {
      if (
        event.origin !== "https://player.vimeo.com" ||
        event.source !== frame.current?.contentWindow
      )
        return;
      const message = playerMessage(event.data);
      if (message?.event === "ready") {
        post("addEventListener", "timeupdate");
        post("addEventListener", "ended");
        post("addEventListener", "play");
        post("addEventListener", "error");
      }
      if (message?.event === "play") setPlaying(true);
      if (message?.event === "error") setPlaying(false);
      if (
        message?.event === "ended" ||
        (message?.event === "timeupdate" &&
          end &&
          (message.data?.seconds ?? 0) >= end)
      ) {
        if (config.once) post("pause");
        else {
          post("setCurrentTime", start);
          post("play");
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [provider, start, end, config.once]);
  if (!source) return null;
  if (source.kind === "file")
    return (
      <video
        className={styles.backgroundVideo}
        src={source.url}
        autoPlay
        muted
        playsInline
        preload="metadata"
        poster={config.photo}
        style={{ visibility: playing ? "visible" : "hidden" }}
        onPlaying={() => setPlaying(true)}
        onError={() => setPlaying(false)}
        onLoadedMetadata={(event) => {
          if (start < event.currentTarget.duration)
            event.currentTarget.currentTime = start;
        }}
        onTimeUpdate={(event) => {
          const video = event.currentTarget;
          if (end && video.currentTime >= end) {
            if (config.once) video.pause();
            else video.currentTime = start;
          }
        }}
        onEnded={(event) => {
          if (!config.once) {
            event.currentTarget.currentTime = start;
            void event.currentTarget.play().catch(() => {});
          }
        }}
      />
    );
  const src =
    source.kind === "youtube"
      ? youtubeOrigin +
        "/embed/" +
        source.id +
        "?" +
        new URLSearchParams({
          autoplay: "1",
          mute: "1",
          playsinline: "1",
          controls: "0",
          enablejsapi: "1",
          origin: window.location.origin,
          rel: "0",
          start: String(start),
          ...(end ? { end: String(end) } : {}),
          ...(!config.once && !start && !end
            ? { loop: "1", playlist: source.id }
            : {}),
        })
      : "https://player.vimeo.com/video/" +
        source.id +
        "?" +
        new URLSearchParams({
          autoplay: "1",
          muted: "1",
          controls: "0",
          playsinline: "1",
          dnt: config.privacy === false ? "0" : "1",
          ...(source.hash ? { h: source.hash } : {}),
        }) +
        "#t=" +
        start +
        "s";
  return (
    <iframe
      ref={frame}
      className={styles.backgroundFrame}
      src={src}
      style={{ visibility: config.photo && !playing ? "hidden" : undefined }}
      title="Vídeo de fundo"
      tabIndex={-1}
      allow="autoplay"
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}
