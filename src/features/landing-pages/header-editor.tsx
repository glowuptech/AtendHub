"use client";

import { ArrowDown, ArrowUp, Menu, Plus, Trash2 } from "lucide-react";
import { ColorPicker } from "./color-picker";
import { DestinationSettings } from "./button-settings";
import {
  newHeaderLink,
  type HeaderLink,
  type LandingHeader,
} from "./header-model";
import { ImageField, type UploadImage } from "./image-field";
import { NumericStyle } from "./inspector-controls";
import type { Block } from "./model";
import styles from "./page.module.css";

export function HeaderEditor({
  value,
  name,
  anchors,
  clientId,
  uploadImage,
  create,
  change,
  remove,
}: {
  value?: LandingHeader;
  name: string;
  anchors: Block[];
  clientId: string;
  uploadImage: UploadImage;
  create: () => void;
  change: (patch: Partial<LandingHeader>) => void;
  remove: () => void;
}) {
  if (!value)
    return (
      <>
        <h3>Cabeçalho</h3>
        <p>
          Adicione o logotipo, o menu e um botão de ação ao topo de{" "}
          {name || "esta página"}.
        </p>
        <button type="button" className={styles.primary} onClick={create}>
          <Plus size={16} /> Adicionar cabeçalho
        </button>
      </>
    );

  function updateItem(index: number, patch: Partial<HeaderLink>) {
    change({
      items: value!.items.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    });
  }
  function moveItem(index: number, offset: number) {
    const items = [...value!.items];
    [items[index], items[index + offset]] = [
      items[index + offset],
      items[index],
    ];
    change({ items });
  }
  const field = (
    item: HeaderLink,
    update: (patch: Partial<HeaderLink>) => void,
  ) => (
    <>
      <label>
        Texto do link
        <input
          maxLength={80}
          value={item.text}
          onChange={(e) => update({ text: e.target.value })}
        />
      </label>
      <DestinationSettings
        label="link"
        block={item}
        anchors={anchors}
        clientId={clientId}
        change={update}
      />
    </>
  );

  return (
    <>
      <h3>
        <Menu size={16} aria-hidden="true" /> Cabeçalho
      </h3>
      <details open>
        <summary>Identidade</summary>
        <div className={styles.headerSettings}>
          <label>
            Nome da marca
            <input
              maxLength={120}
              value={value.name}
              onChange={(e) => change({ name: e.target.value })}
            />
          </label>
          <ImageField
            label="Logotipo"
            value={value.logo}
            change={(logo) => change({ logo })}
            upload={uploadImage}
          />
          <NumericStyle
            label="Largura do logotipo"
            min={40}
            max={240}
            fallback={124}
            value={value.logoWidth}
            change={(logoWidth) => change({ logoWidth: logoWidth ?? 124 })}
          />
        </div>
      </details>
      <details open>
        <summary>Links do menu</summary>
        {value.items.map((item, index) => (
          <details key={item.id}>
            <summary>{item.text || "Link " + (index + 1)}</summary>
            <div className={styles.headerSettings}>
              {field(item, (patch) => updateItem(index, patch))}
              <div className={styles.actions}>
                <button
                  type="button"
                  aria-label="Subir link"
                  disabled={!index}
                  onClick={() => moveItem(index, -1)}
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  type="button"
                  aria-label="Descer link"
                  disabled={index === value.items.length - 1}
                  onClick={() => moveItem(index, 1)}
                >
                  <ArrowDown size={15} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    change({
                      items: value.items.filter((link) => link.id !== item.id),
                    })
                  }
                >
                  <Trash2 size={14} /> Remover link
                </button>
              </div>
            </div>
          </details>
        ))}
        <button
          type="button"
          disabled={value.items.length >= 10}
          onClick={() => change({ items: [...value.items, newHeaderLink()] })}
        >
          Adicionar link
        </button>
      </details>
      <details>
        <summary>Botão de ação (CTA)</summary>
        <div className={styles.headerSettings}>
          {value.cta ? (
            <>
              {field(value.cta, (patch) =>
                change({ cta: { ...value.cta!, ...patch } }),
              )}
              <label>
                <input
                  type="checkbox"
                  checked={value.ctaOutline}
                  onChange={(e) => {
                    const ctaOutline = e.target.checked;
                    change({
                      ctaOutline,
                      ctaInk:
                        ctaOutline && value.ctaInk === "#ffffff"
                          ? value.ctaBackground
                          : !ctaOutline && value.ctaInk === value.ctaBackground
                            ? "#ffffff"
                            : value.ctaInk,
                    });
                  }}
                />{" "}
                Usar somente contorno
              </label>
              <ColorPicker
                label="Cor do botão"
                value={value.ctaBackground}
                fallback="#5943aa"
                change={(ctaBackground) => change({ ctaBackground })}
                reset={() => change({ ctaBackground: "#5943aa" })}
              />
              <ColorPicker
                label="Cor do texto do botão"
                value={value.ctaInk}
                fallback="#ffffff"
                change={(ctaInk) => change({ ctaInk })}
                reset={() => change({ ctaInk: "#ffffff" })}
              />
              <button type="button" onClick={() => change({ cta: undefined })}>
                Remover CTA
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => change({ cta: newHeaderLink("Agendar") })}
            >
              Adicionar CTA
            </button>
          )}
        </div>
      </details>
      <details>
        <summary>Aparência e celular</summary>
        <div className={styles.headerSettings}>
          <ColorPicker
            label="Fundo do cabeçalho"
            value={value.background}
            fallback="#ffffff"
            change={(background) => change({ background })}
            reset={() => change({ background: "#ffffff" })}
          />
          <ColorPicker
            label="Cor do menu"
            value={value.ink}
            fallback="#242036"
            change={(ink) => change({ ink })}
            reset={() => change({ ink: "#242036" })}
          />
          <NumericStyle
            label="Altura do cabeçalho"
            min={44}
            max={140}
            fallback={64}
            value={value.height}
            change={(height) => change({ height: height ?? 64 })}
          />
          <NumericStyle
            label="Largura máxima"
            min={480}
            max={1800}
            fallback={1200}
            value={value.width}
            change={(width) => change({ width: width ?? 1200 })}
          />
          <label>
            <input
              type="checkbox"
              checked={value.sticky}
              onChange={(e) => change({ sticky: e.target.checked })}
            />{" "}
            Fixar no topo ao rolar
          </label>
          <label>
            Menu no celular
            <select
              value={value.mobileMenu}
              onChange={(e) =>
                change({
                  mobileMenu: e.target.value as LandingHeader["mobileMenu"],
                })
              }
            >
              <option value="icon">Ícone sanduíche</option>
              <option value="text">Texto Menu</option>
              <option value="both">Ícone e texto</option>
            </select>
          </label>
        </div>
      </details>
      <button type="button" onClick={remove}>
        Remover cabeçalho
      </button>
    </>
  );
}
