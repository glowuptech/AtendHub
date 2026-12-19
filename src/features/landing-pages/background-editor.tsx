"use client";
import { useState } from "react";
import { Brush, GalleryHorizontal, Images, Video } from "lucide-react";
import { ColorPicker } from "./color-picker";
import { ImageField, type UploadImage } from "./image-field";
import { ImageDisplayControls } from "./image-display-controls";
import { NumericStyle } from "./inspector-controls";
import { videoSource, type Backdrop } from "./background-model";
import styles from "./page.module.css";

const kinds = [
  ["classic", "Clássico", Brush],
  ["gradient", "Gradiente", GalleryHorizontal],
  ["video", "Vídeo", Video],
  ["slides", "Apresentação", Images],
] as const;

export function BackgroundEditor({
  normal,
  hover,
  change,
  uploadImage,
  uploadVideo,
}: {
  normal: Backdrop;
  hover?: Backdrop;
  change: (hover: boolean, value?: Backdrop) => void;
  uploadImage: UploadImage;
  uploadVideo: UploadImage;
}) {
  const [hovering, setHovering] = useState(false);
  const value = (hovering ? hover : normal) ?? { type: "classic" };
  const apply = (patch: Partial<Backdrop>) =>
    change(hovering, { ...value, ...patch });
  function uploadSlide(file: File, index?: number) {
    return uploadImage(file, (url) => {
      const slides = [...(value.slides ?? [])];
      if (index === undefined) slides.push(url);
      else slides[index] = url;
      apply({ slides });
    });
  }
  const check = (
    key:
      | "mouse"
      | "once"
      | "playMobile"
      | "privacy"
      | "loop"
      | "lazy"
      | "kenBurns",
    label: string,
    fallback = false,
  ) => (
    <label>
      <input
        type="checkbox"
        checked={value[key] ?? fallback}
        onChange={(event) => apply({ [key]: event.target.checked })}
      />{" "}
      {label}
    </label>
  );
  return (
    <div className={styles.backgroundEditor}>
      <div className={styles.tabs}>
        <button
          type="button"
          aria-pressed={!hovering}
          onClick={() => setHovering(false)}
        >
          Normal
        </button>
        <button
          type="button"
          aria-pressed={hovering}
          onClick={() => setHovering(true)}
        >
          Ao passar o mouse
        </button>
      </div>
      <div
        role="group"
        aria-label="Tipo de plano de fundo"
        className={styles.backgroundKinds}
      >
        {kinds.map(([type, label, Icon]) => (
          <button
            type="button"
            key={type}
            title={label}
            aria-pressed={value.type === type && (!hovering || !!hover)}
            onClick={() => apply({ type })}
          >
            <Icon size={16} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      {hovering && hover && (
        <button type="button" onClick={() => change(true, undefined)}>
          Restaurar fundo normal
        </button>
      )}
      {(!hovering || hover) && (
        <>
          <ColorPicker
            label="Cor de fundo"
            value={value.color}
            fallback="#ffffff"
            change={(color) => apply({ color })}
            reset={() => apply({ color: undefined })}
          />
          {value.type === "gradient" && (
            <>
              <NumericStyle
                label="Posição da primeira cor"
                unit="%"
                min={0}
                max={100}
                fallback={0}
                value={value.startStop}
                change={(startStop) => apply({ startStop })}
              />
              <ColorPicker
                label="Segunda cor"
                value={value.second}
                fallback="#5943aa"
                change={(second) => apply({ second })}
                reset={() => apply({ second: undefined })}
              />
              <NumericStyle
                label="Posição da segunda cor"
                unit="%"
                min={0}
                max={100}
                fallback={100}
                value={value.endStop}
                change={(endStop) => apply({ endStop })}
              />
              <label>
                Tipo de gradiente
                <select
                  value={value.gradient ?? "linear"}
                  onChange={(event) =>
                    apply({
                      gradient: event.target.value as Backdrop["gradient"],
                    })
                  }
                >
                  <option value="linear">Linear</option>
                  <option value="radial">Radial</option>
                </select>
              </label>
              {value.gradient !== "radial" && (
                <NumericStyle
                  label="Ângulo"
                  unit="°"
                  min={0}
                  max={360}
                  fallback={180}
                  value={value.angle}
                  change={(angle) => apply({ angle })}
                />
              )}
            </>
          )}
          {(value.type === "classic" || value.type === "video") && (
            <ImageField
              label={
                value.type === "video" ? "Capa do vídeo" : "Imagem de fundo"
              }
              upload={uploadImage}
              value={value.photo}
              change={(photo) => apply({ photo })}
            />
          )}
          {value.type === "video" && (
            <>
              <label>
                Link do vídeo
                <input
                  type="url"
                  value={value.video ?? ""}
                  placeholder="YouTube, Vimeo ou MP4/WebM"
                  onChange={(event) => apply({ video: event.target.value })}
                />
              </label>
              {value.video && !videoSource(value.video) && (
                <small>
                  Informe um link HTTPS válido de YouTube, Vimeo, MP4 ou WebM.
                </small>
              )}
              <label>
                Enviar vídeo · MP4 ou WebM até 50 MB
                <input
                  type="file"
                  accept="video/mp4,video/webm"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file)
                      void uploadVideo(file, (video) => apply({ video }));
                  }}
                />
              </label>
              <label>
                Início (segundos)
                <input
                  type="number"
                  min={0}
                  max={86400}
                  value={value.start ?? ""}
                  onChange={(e) =>
                    apply({
                      start: e.target.value
                        ? e.target.valueAsNumber
                        : undefined,
                    })
                  }
                />
              </label>
              <label>
                Término (segundos)
                <input
                  type="number"
                  min={0}
                  max={86400}
                  value={value.end ?? ""}
                  onChange={(e) =>
                    apply({
                      end: e.target.value ? e.target.valueAsNumber : undefined,
                    })
                  }
                />
              </label>
              {check("once", "Reproduzir uma vez")}
              {check("playMobile", "Reproduzir no celular")}
              {check("privacy", "Modo de privacidade", true)}
            </>
          )}
          {value.type === "slides" && (
            <>
              <div className={styles.slideList}>
                {(value.slides ?? []).map((url, index) => (
                  <ImageField
                    key={index}
                    label={"Slide " + (index + 1)}
                    value={url}
                    change={() =>
                      apply({
                        slides: value.slides?.filter(
                          (_, item) => item !== index,
                        ),
                      })
                    }
                    upload={(file) => uploadSlide(file, index)}
                  />
                ))}
              </div>
              {(value.slides?.length ?? 0) < 12 && (
                <ImageField
                  label="Adicionar slide"
                  upload={(file) => uploadSlide(file)}
                  change={() => {}}
                />
              )}
              {check("loop", "Repetição infinita", true)}
              <NumericStyle
                label="Duração do slide"
                unit="ms"
                min={1000}
                max={60000}
                step={100}
                fallback={5000}
                value={value.interval}
                change={(interval) => apply({ interval })}
              />
              <label>
                Transição
                <select
                  value={value.transition ?? "fade"}
                  onChange={(e) =>
                    apply({
                      transition: e.target.value as Backdrop["transition"],
                    })
                  }
                >
                  <option value="fade">Dissolver</option>
                  <option value="right">Deslizar à direita</option>
                  <option value="left">Deslizar à esquerda</option>
                  <option value="up">Deslizar para cima</option>
                  <option value="down">Deslizar para baixo</option>
                </select>
              </label>
              <NumericStyle
                label="Duração da transição"
                unit="ms"
                min={0}
                max={3000}
                step={50}
                fallback={500}
                value={value.transitionTime}
                change={(transitionTime) => apply({ transitionTime })}
              />
              {check("lazy", "Carregar quando estiver perto da tela", true)}
              {check("kenBurns", "Zoom suave (Ken Burns)")}
            </>
          )}
          {(value.photo || value.type === "slides") && (
            <ImageDisplayControls
              value={value.display}
              change={(patch) =>
                apply({ display: { ...value.display, ...patch } })
              }
            />
          )}
          {value.photo && (
            <NumericStyle
              label="Escurecer imagem"
              unit="%"
              min={0}
              max={90}
              fallback={35}
              value={value.shade}
              change={(shade) => apply({ shade })}
            />
          )}
          {(value.photo ||
            value.type === "slides" ||
            value.type === "gradient") &&
            check("mouse", "Mover fundo com o mouse")}
        </>
      )}
    </div>
  );
}
