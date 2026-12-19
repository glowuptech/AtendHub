"use client";
import { useState } from "react";
import useSWR from "swr";
import { isPublicLink } from "@/features/client-links/model";
import { Settings } from "lucide-react";
import { ButtonIcon, iconName } from "./button-icons";
import {
  buttonIcons,
  type ButtonTarget,
  type Destination,
} from "./button-targets";
import type { Block } from "./model";
import styles from "./page.module.css";

const labels = {
  url: "URL externa",
  form: "Formulário",
  bio: "Links da bio",
  landing: "Landing page",
  anchor: "Âncora desta página",
};
export function ButtonSettings({
  block,
  anchors,
  change,
  clientId,
}: {
  block: Block;
  anchors: Block[];
  change: (patch: Partial<Block>) => void;
  clientId: string;
}) {
  const [open, setOpen] = useState(false);
  const kind = block.buttonTarget?.kind ?? "url";
  const needsCatalog = kind !== "url" && kind !== "anchor";
  const { data, error } = useSWR<Destination[]>(
    needsCatalog ? "/api/clients/" + clientId + "/landing-destinations" : null,
    async (url: string) => {
      const response = await fetch(url);
      if (!response.ok) throw Error("Não foi possível carregar os destinos.");
      return response.json();
    },
  );
  const choices =
    kind === "anchor"
      ? anchors
          .filter((anchor) => anchor.anchorName)
          .map((anchor) => ({ id: anchor.id, label: "#" + anchor.anchorName }))
      : (data ?? []).filter((option) => option.kind === kind);
  const selected = block.buttonTarget?.id ?? "";
  const selectedLabel = choices.find((option) => option.id === selected)?.label;
  return (
    <>
      <div className={styles.linkSettings}>
        {kind === "url" ? (
          <label>
            URL HTTPS
            <input
              value={block.url}
              onChange={(e) => change({ url: e.target.value })}
            />
          </label>
        ) : (
          <div>
            <strong>Destino do botão</strong>
            <div>{selectedLabel ?? labels[kind]}</div>
          </div>
        )}
        <button
          type="button"
          aria-label="Configurar destino do botão"
          title="Configurar destino do botão"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <Settings size={16} />
        </button>
      </div>
      {open && (
        <div className={styles.pencilPanel}>
          <label>
            Tipo de destino
            <select
              value={kind}
              onChange={(e) => {
                const next = e.target.value as keyof typeof labels;
                change({
                  ...(next !== "url" && block.url && !isPublicLink(block.url)
                    ? { url: "" }
                    : {}),
                  buttonTarget:
                    next === "url" ? undefined : { kind: next, id: "" },
                });
              }}
            >
              {Object.entries(labels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {kind !== "url" && (
            <label>
              Destino
              <select
                value={selected}
                onChange={(e) =>
                  change({
                    buttonTarget: {
                      kind: kind as ButtonTarget["kind"],
                      id: e.target.value,
                    },
                  })
                }
              >
                <option value="">Selecione um destino</option>
                {selected && !selectedLabel && (
                  <option value={selected}>Destino indisponível</option>
                )}
                {choices.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {needsCatalog && error && <p role="alert">{error.message}</p>}
          {needsCatalog && !data && !error && (
            <small>Carregando destinos…</small>
          )}
          {((needsCatalog && data && !choices.length) ||
            (kind === "anchor" && !choices.length)) && (
            <small>
              {kind === "anchor"
                ? "Adicione e nomeie uma âncora na página."
                : "Nenhum conteúdo publicado desse tipo."}
            </small>
          )}
          <label>
            <input
              type="checkbox"
              checked={kind !== "anchor" && !!block.newTab}
              disabled={kind === "anchor"}
              onChange={(e) => change({ newTab: e.target.checked })}
            />{" "}
            Abrir em nova aba
          </label>
        </div>
      )}
      <label>
        Ícone
        <select
          value={block.icon ?? ""}
          onChange={(e) =>
            change({ icon: (e.target.value || undefined) as Block["icon"] })
          }
        >
          <option value="">Sem ícone</option>
          {buttonIcons.map((icon) => (
            <option key={icon} value={icon}>
              {iconName(icon)}
            </option>
          ))}
        </select>
      </label>
      {block.icon && (
        <div className={styles.linkSettings}>
          <label>
            Posição do ícone
            <select
              value={block.iconSide ?? "left"}
              onChange={(e) =>
                change({ iconSide: e.target.value as Block["iconSide"] })
              }
            >
              <option value="left">Esquerda</option>
              <option value="right">Direita</option>
            </select>
          </label>
          <ButtonIcon name={block.icon} />
        </div>
      )}
    </>
  );
}
