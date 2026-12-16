"use client";
import { useState } from "react";
import useSWR from "swr";
import { useClientOrigin } from "@/features/client-domains/settings";
import { profileFonts } from "@/lib/profile-fonts";
import {
  element,
  initial,
  names,
  newSection,
  templates,
  type Block,
  type Entry,
  type PageData,
  type Section,
} from "./model";
import { LandingView } from "./view";
import styles from "./page.module.css";

async function request(url: string, init?: RequestInit) {
  const res = await fetch(url, init);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || "Falha ao acessar as páginas.");
  return body;
}
export function LandingEditor({ clientId }: { clientId: string }) {
  const endpoint = "/api/clients/" + clientId + "/landing-pages";
  const { data, error, mutate } = useSWR<Entry[]>(endpoint, request);
  const origin = useClientOrigin(clientId);
  const [entry, setEntry] = useState<Entry | null>(null),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, notify] = useState(""),
    [mobile, setMobile] = useState(false);
  const [template, setTemplate] = useState("Serviço");
  const page = entry?.draft;
  function open(e: Entry) {
    setEntry(e);
    setDirty(!e.revision);
    notify("");
  }
  function edit(fn: (p: PageData) => void) {
    if (!entry) return;
    const draft = structuredClone(entry.draft);
    fn(draft);
    setEntry({ ...entry, draft });
    setDirty(true);
    notify("");
  }
  async function save(action: string) {
    if (!entry || busy) return;
    setBusy(true);
    notify("");
    try {
      const saved: Entry = await request(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...entry, action }),
      });
      setEntry(saved);
      setDirty(false);
      await mutate(
        (rows) => [saved, ...(rows ?? []).filter((r) => r.id !== saved.id)],
        { revalidate: false },
      );
      notify(
        action === "publish"
          ? "Página publicada."
          : action === "unpublish"
            ? "Página retirada do ar."
            : "Rascunho salvo.",
      );
    } catch (e) {
      notify(e instanceof Error ? e.message : "Falha ao salvar.");
    } finally {
      setBusy(false);
    }
  }
  if (!entry || !page)
    return (
      <section aria-label="Landing pages" className={styles.studio}>
        <div className={styles.toolbar}>
          <h2>Landing pages</h2>
          <div className={styles.actions}>
            <select
              aria-label="Template"
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
            >
              {templates.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <button
              className={styles.primary}
              onClick={() => open(initial(template))}
            >
              Criar página
            </button>
          </div>
        </div>
        {error ? (
          <p role="alert">{error.message}</p>
        ) : !data ? (
          <p>Carregando páginas…</p>
        ) : !data.length ? (
          <p>Escolha um template para criar a primeira página deste cliente.</p>
        ) : (
          <div className={styles.cards}>
            {data.map((row) => (
              <article key={row.id} className={styles.card}>
                <h3>{row.draft.name}</h3>
                <span>{row.published_slug ? "Publicada" : "Rascunho"}</span>
                <div className={styles.actions}>
                  <button onClick={() => open(row)}>Editar</button>
                  <button
                    onClick={() => {
                      const copy = initial("Em branco");
                      open({
                        ...copy,
                        draft: {
                          ...structuredClone(row.draft),
                          slug: copy.draft.slug,
                          name: (row.draft.name + " (cópia)").slice(0, 100),
                        },
                      });
                    }}
                  >
                    Duplicar
                  </button>
                </div>
                {row.published_slug && (
                  <a
                    href={(origin || "") + "/lp/" + row.published_slug}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Abrir página
                  </a>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    );
  function moveSection(from: number, to: number) {
    edit((p) => {
      const [s] = p.sections.splice(from, 1);
      p.sections.splice(to, 0, s);
    });
  }
  return (
    <section aria-label="Editor de landing page" className={styles.studio}>
      <header className={styles.toolbar}>
        <div>
          <button
            disabled={busy}
            onClick={() => {
              if (!dirty || confirm("Sair e descartar alterações pendentes?"))
                setEntry(null);
            }}
          >
            ← Páginas
          </button>{" "}
          <strong>{page.name}</strong>
        </div>
        <div className={styles.actions}>
          {entry.published_slug && (
            <a
              href={(origin || "") + "/lp/" + entry.published_slug}
              target="_blank"
              rel="noreferrer"
            >
              Abrir publicada
            </a>
          )}
          <button disabled={busy} onClick={() => save("save")}>
            Salvar rascunho
          </button>
          <button
            disabled={busy}
            className={styles.primary}
            onClick={() => save("publish")}
          >
            Publicar
          </button>
        </div>
      </header>
      <span role="status">
        {busy
          ? "Salvando…"
          : notice || (dirty ? "Alterações pendentes" : "Versão salva")}
      </span>
      <div className={styles.workspace}>
        <fieldset disabled={busy} className={styles.panel}>
          <details>
            <summary>Página, estilo e SEO</summary>
            {(
              [
                ["name", "Nome e título da página"],
                ["slug", "Endereço /lp/"],
                ["description", "Descrição para busca"],
                ["pixel", "ID do Meta Pixel"],
              ] as const
            ).map(([k, l]) => (
              <label key={k}>
                {l}
                <input
                  value={page[k]}
                  onChange={(e) =>
                    edit((p) => {
                      p[k] = e.target.value;
                    })
                  }
                />
              </label>
            ))}
            <label>
              Fonte
              <select
                value={page.font}
                onChange={(e) =>
                  edit((p) => {
                    p.font = e.target.value as PageData["font"];
                  })
                }
              >
                {profileFonts.map((f) => (
                  <option key={f} value={f}>
                    {f === "system" ? "Sistema" : f}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Cor dos botões
              <input
                type="color"
                value={page.accent}
                onChange={(e) =>
                  edit((p) => {
                    p.accent = e.target.value;
                  })
                }
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={page.indexable}
                onChange={(e) =>
                  edit((p) => {
                    p.indexable = e.target.checked;
                  })
                }
              />
              Permitir indexação
            </label>
            {entry.published_slug && (
              <button onClick={() => save("unpublish")}>Retirar do ar</button>
            )}
          </details>
          <h3>Seções</h3>
          {page.sections.map((s, i) => (
            <details
              key={s.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const id = e.dataTransfer.getData(
                  "application/x-landing-section",
                );
                const from = page.sections.findIndex((v) => v.id === id);
                if (from >= 0) moveSection(from, i);
              }}
            >
              <summary
                draggable
                onDragStart={(e) =>
                  e.dataTransfer.setData("application/x-landing-section", s.id)
                }
              >
                Seção {i + 1} · {s.columns.length}{" "}
                {s.columns.length === 1 ? "coluna" : "colunas"}
              </summary>
              <div className={styles.actions}>
                <button disabled={!i} onClick={() => moveSection(i, i - 1)}>
                  Subir
                </button>
                <button
                  disabled={i === page.sections.length - 1}
                  onClick={() => moveSection(i, i + 1)}
                >
                  Descer
                </button>
                <button
                  onClick={() =>
                    edit((p) => {
                      p.sections.splice(i, 1);
                    })
                  }
                >
                  Excluir seção
                </button>
              </div>
              <label>
                Divisão
                <select
                  value={s.layout}
                  onChange={(e) =>
                    edit((p) => {
                      const section = p.sections[i];
                      section.layout = e.target.value as Section["layout"];
                      const n = section.layout.split(" ").length;
                      const overflow = section.columns.splice(n).flat();
                      section.columns[n - 1]?.push(...overflow);
                      while (section.columns.length < n)
                        section.columns.push([]);
                    })
                  }
                >
                  {[
                    ["1", "Uma coluna"],
                    ["1 1", "Duas iguais"],
                    ["3 2", "60 / 40"],
                    ["1 1 1", "Três iguais"],
                  ].map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Alinhamento
                <select
                  value={s.align}
                  onChange={(e) =>
                    edit((p) => {
                      p.sections[i].align = e.target.value as Section["align"];
                    })
                  }
                >
                  <option value="left">Esquerda</option>
                  <option value="center">Centro</option>
                  <option value="right">Direita</option>
                </select>
              </label>
              <label>
                Espaçamento vertical · {s.padding}px
                <input
                  type="range"
                  min="0"
                  max="160"
                  value={s.padding}
                  onChange={(e) =>
                    edit((p) => {
                      p.sections[i].padding = Number(e.target.value);
                    })
                  }
                />
              </label>
              <label>
                Largura máxima · {s.width}px
                <input
                  type="range"
                  min="320"
                  max="1600"
                  value={s.width}
                  onChange={(e) =>
                    edit((p) => {
                      p.sections[i].width = Number(e.target.value);
                    })
                  }
                />
              </label>
              {s.columns.length > 1 && (
                <label>
                  <input
                    type="checkbox"
                    checked={s.reverseMobile}
                    onChange={(e) =>
                      edit((p) => {
                        p.sections[i].reverseMobile = e.target.checked;
                      })
                    }
                  />
                  Inverter colunas no celular
                </label>
              )}
              {(["background", "color"] as const).map((k) => (
                <label key={k}>
                  {k === "background" ? "Cor de fundo" : "Cor do texto"}
                  <input
                    type="color"
                    value={s[k]}
                    onChange={(e) =>
                      edit((p) => {
                        p.sections[i][k] = e.target.value;
                      })
                    }
                  />
                </label>
              ))}
              {s.columns.map((col, j) => (
                <fieldset
                  key={j}
                  onDrop={(event) => {
                    const id = event.dataTransfer.getData(
                      "application/x-landing-element",
                    );
                    if (!id) return;
                    event.preventDefault();
                    event.stopPropagation();
                    edit((p) => {
                      for (const section of p.sections) {
                        for (const column of section.columns) {
                          const at = column.findIndex((b) => b.id === id);
                          if (at >= 0) {
                            p.sections[i].columns[j].push(
                              ...column.splice(at, 1),
                            );
                            return;
                          }
                        }
                      }
                    });
                  }}
                >
                  <legend>Coluna {j + 1}</legend>
                  {col.map((b, k) => {
                    const update = (patch: Partial<Block>) =>
                      edit((p) =>
                        Object.assign(p.sections[i].columns[j][k], patch),
                      );
                    return (
                      <details key={b.id} id={"lp-edit-" + b.id}>
                        <summary
                          draggable
                          onDragStart={(e) =>
                            e.dataTransfer.setData(
                              "application/x-landing-element",
                              b.id,
                            )
                          }
                        >
                          {names[b.type]} · {b.text.slice(0, 25)}
                        </summary>
                        {!["divider", "spacer"].includes(b.type) && (
                          <label>
                            {b.type === "image"
                              ? "Texto alternativo"
                              : b.type === "list"
                                ? "Um item por linha"
                                : "Conteúdo"}
                            <textarea
                              value={b.text}
                              onChange={(e) => update({ text: e.target.value })}
                            />
                          </label>
                        )}
                        {["image", "button", "video"].includes(b.type) && (
                          <label>
                            URL HTTPS
                            <input
                              value={b.url}
                              onChange={(e) => update({ url: e.target.value })}
                            />
                          </label>
                        )}
                        {b.type === "button" && (
                          <label>
                            Evento ao clicar
                            <select
                              value={b.event}
                              onChange={(e) =>
                                update({
                                  event: e.target.value as Block["event"],
                                })
                              }
                            >
                              {[
                                "",
                                "Contact",
                                "InitiateCheckout",
                                "ViewContent",
                              ].map((v) => (
                                <option key={v} value={v}>
                                  {v || "Sem evento"}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        <div className={styles.actions}>
                          <button
                            disabled={!k}
                            onClick={() =>
                              edit((p) => {
                                const a = p.sections[i].columns[j];
                                a.splice(k - 1, 0, ...a.splice(k, 1));
                              })
                            }
                          >
                            Subir
                          </button>
                          <button
                            disabled={k === col.length - 1}
                            onClick={() =>
                              edit((p) => {
                                const a = p.sections[i].columns[j];
                                a.splice(k + 1, 0, ...a.splice(k, 1));
                              })
                            }
                          >
                            Descer
                          </button>
                          <button
                            onClick={() =>
                              edit((p) => {
                                p.sections[i].columns[j].splice(k, 1);
                              })
                            }
                          >
                            Excluir elemento
                          </button>
                        </div>
                      </details>
                    );
                  })}
                  <select
                    aria-label={"Adicionar elemento à coluna " + (j + 1)}
                    value=""
                    onChange={(e) => {
                      const t = e.target.value as Block["type"];
                      edit((p) => {
                        p.sections[i].columns[j].push(element(t, names[t]));
                      });
                    }}
                  >
                    <option value="" disabled>
                      + Adicionar elemento
                    </option>
                    {Object.entries(names).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </fieldset>
              ))}
            </details>
          ))}
          <button
            onClick={() =>
              edit((p) => {
                p.sections.push(newSection());
              })
            }
          >
            + Adicionar seção
          </button>
        </fieldset>
        <aside className={styles.canvas} aria-label="Prévia da landing page">
          <div className={styles.toolbar}>
            <strong>Prévia</strong>
            <button aria-pressed={mobile} onClick={() => setMobile(!mobile)}>
              {mobile ? "Ver desktop" : "Ver celular"}
            </button>
          </div>
          <div
            className={styles.screen}
            style={{ maxWidth: mobile ? 390 : undefined }}
          >
            <LandingView
              page={page}
              preview
              onSelect={(id) => {
                const block = document.getElementById(
                  "lp-edit-" + id,
                ) as HTMLDetailsElement | null;
                if (!block) return;
                const parent = block.parentElement?.closest("details");
                if (parent) parent.open = true;
                block.open = true;
                block
                  .querySelector<HTMLElement>("textarea,input,button")
                  ?.focus();
              }}
            />
          </div>
        </aside>
      </div>
    </section>
  );
}
