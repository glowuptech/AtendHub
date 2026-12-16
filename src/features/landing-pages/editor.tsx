"use client";
import { useRef, useState } from "react";
import useSWR from "swr";
import { useClientOrigin } from "@/features/client-domains/settings";
import { profileFonts } from "@/lib/profile-fonts";
import {
  element,
  initial,
  names,
  newSection,
  templates,
  presetSection,
  sectionPresets,
  type Block,
  type Entry,
  type PageData,
  type Section,
} from "./model";
import { Library, Inspector, widgetMime, blockMime } from "./studio-tools";
import {
  LayoutGrid,
  Layers,
  Settings2,
  Plus,
  Undo2,
  Redo2,
  Monitor,
  Smartphone,
  Eye,
  Pencil,
  Copy,
  X,
} from "lucide-react";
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
  const [tool, setTool] = useState<
    "library" | "structure" | "page" | "element"
  >("library");
  const [selected, setSelected] = useState("");
  const [target, setTarget] = useState({ section: 0, column: 0 });
  const [clean, setClean] = useState(false);
  const past = useRef<PageData[]>([]),
    future = useRef<PageData[]>([]);
  const page = entry?.draft;
  function open(e: Entry) {
    setEntry(e);
    setSelected("");
    setTool("library");
    setClean(false);
    setTarget({ section: 0, column: 0 });
    past.current = [];
    future.current = [];
    setDirty(!e.revision);
    notify("");
  }
  function edit(fn: (p: PageData) => void) {
    if (!entry || busy) return;
    const draft = structuredClone(entry.draft);
    fn(draft);
    past.current = [...past.current.slice(-39), entry.draft];
    future.current = [];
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
                <h3>{row.draft.name.trim() || "Rascunho sem nome"}</h3>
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
  const current = page.sections
    .flatMap((s) => s.columns.flat())
    .find((b) => b.id === selected);
  function history(back: boolean) {
    if (!entry || busy) return;
    const from = back ? past : future,
      to = back ? future : past;
    const draft = from.current.pop();
    if (!draft) return;
    to.current.push(entry.draft);
    setEntry({ ...entry, draft });
    setDirty(true);
    notify("");
  }
  function pick(id: string, section: number, column: number) {
    setSelected(id);
    setTarget({ section, column });
    setTool("element");
  }
  function place(
    section: number,
    column: number,
    index: number,
    type?: Block["type"],
    moveId?: string,
  ) {
    if (busy) return;
    edit((p) => {
      if (!p.sections.length) p.sections.push(newSection());
      const si = Math.min(section, p.sections.length - 1),
        ci = Math.min(column, p.sections[si].columns.length - 1);
      const dest = p.sections[si].columns[ci];
      let block: Block | undefined;
      if (type) block = element(type, names[type]);
      else
        for (const sec of p.sections)
          for (const col of sec.columns) {
            const old = col.findIndex((b) => b.id === moveId);
            if (old >= 0) {
              if (col === dest && old < index) index--;
              [block] = col.splice(old, 1);
            }
          }
      if (block) {
        dest.splice(index, 0, block);
        pick(block.id, si, ci);
      }
    });
  }
  function drop(e: React.DragEvent, si: number, ci: number, index: number) {
    e.preventDefault();
    e.stopPropagation();
    const type = e.dataTransfer.getData(widgetMime) as Block["type"];
    if (Object.hasOwn(names, type)) place(si, ci, index, type);
    else if (e.dataTransfer.getData(blockMime))
      place(si, ci, index, undefined, e.dataTransfer.getData(blockMime));
  }
  function addLayout(layout: Section["layout"]) {
    edit((p) => {
      const section = newSection();
      section.layout = layout;
      section.columns = layout.split(" ").map(() => []);
      p.sections.push(section);
      setTarget({ section: p.sections.length - 1, column: 0 });
      setSelected("");
      setTool("library");
    });
  }
  function editSection(id: string) {
    setTool("structure");
    requestAnimationFrame(() => {
      const panel = document.getElementById(
        "lp-section-" + id,
      ) as HTMLDetailsElement | null;
      if (panel) {
        panel.open = true;
        panel.querySelector("summary")?.focus();
      }
    });
  }
  function duplicateSection(index: number) {
    edit((p) => {
      const copy = structuredClone(p.sections[index]);
      copy.id = crypto.randomUUID();
      for (const column of copy.columns)
        for (const block of column) block.id = crypto.randomUUID();
      p.sections.splice(index + 1, 0, copy);
    });
    setTarget({ section: index + 1, column: 0 });
    setSelected("");
    setTool("library");
  }
  function deleteSection(index: number) {
    if (!window.confirm(`Excluir a seção ${index + 1}?`)) return;
    if (
      !window.confirm(
        `Confirmar a exclusão da seção ${index + 1} e de todos os elementos dela?`,
      )
    )
      return;
    edit((p) => {
      p.sections.splice(index, 1);
    });
    setTarget({ section: Math.max(0, index - 1), column: 0 });
    setSelected("");
    setTool("library");
  }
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
          <nav aria-label="Ferramentas do editor" className={styles.toolnav}>
            {(
              [
                ["library", "Elementos", LayoutGrid],
                ["structure", "Estrutura", Layers],
                ["page", "Página", Settings2],
              ] as const
            ).map(([key, title, Icon]) => (
              <button
                key={key}
                aria-pressed={tool === key}
                onClick={() => setTool(key)}
              >
                <Icon size={17} />
                {title}
              </button>
            ))}
          </nav>
          {tool === "library" && (
            <>
              <Library
                insert={(type) =>
                  place(
                    target.section,
                    target.column,
                    Number.MAX_SAFE_INTEGER,
                    type,
                  )
                }
              />
              <h3>Seções prontas</h3>
              <div className={styles.presets}>
                {sectionPresets.map((t) => (
                  <button
                    key={t}
                    onClick={() =>
                      edit((p) => {
                        p.sections.push(presetSection(t));
                        setTarget({
                          section: p.sections.length - 1,
                          column: 0,
                        });
                      })
                    }
                  >
                    <Layers size={15} />
                    {t}
                    <Plus size={14} />
                  </button>
                ))}
              </div>
            </>
          )}
          {tool === "element" && !current && (
            <button onClick={() => setTool("library")}>
              Voltar aos elementos
            </button>
          )}
          {tool === "element" && current && (
            <Inspector
              clientId={clientId}
              key={current.id}
              block={current}
              change={(patch) =>
                edit((p) => {
                  const b = p.sections
                    .flatMap((s) => s.columns.flat())
                    .find((b) => b.id === selected);
                  if (b) Object.assign(b, patch);
                })
              }
              duplicate={() =>
                edit((p) => {
                  for (const sec of p.sections)
                    for (const col of sec.columns) {
                      const at = col.findIndex((b) => b.id === selected);
                      if (at >= 0) {
                        const copy = { ...col[at], id: crypto.randomUUID() };
                        col.splice(at + 1, 0, copy);
                        setSelected(copy.id);
                        return;
                      }
                    }
                })
              }
              remove={() =>
                edit((p) => {
                  for (const sec of p.sections)
                    sec.columns = sec.columns.map((col) =>
                      col.filter((b) => b.id !== selected),
                    );
                  setTool("library");
                  setSelected("");
                })
              }
            />
          )}
          {tool === "page" && (
            <>
              <details open>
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
                  <button onClick={() => save("unpublish")}>
                    Retirar do ar
                  </button>
                )}
              </details>
            </>
          )}
          {tool === "structure" && (
            <>
              <h3>Seções</h3>
              {page.sections.map((s, i) => (
                <details
                  key={s.id}
                  id={"lp-section-" + s.id}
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
                      e.dataTransfer.setData(
                        "application/x-landing-section",
                        s.id,
                      )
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
                    <button onClick={() => deleteSection(i)}>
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
                          p.sections[i].align = e.target
                            .value as Section["align"];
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
                  <label>
                    Imagem de fundo (URL HTTPS)
                    <input
                      value={s.photo ?? ""}
                      onChange={(e) =>
                        edit((p) => {
                          p.sections[i].photo = e.target.value;
                        })
                      }
                    />
                  </label>
                  {s.photo && (
                    <label>
                      Escurecer imagem · {s.shade ?? 35}%
                      <input
                        type="range"
                        min="0"
                        max="90"
                        value={s.shade ?? 35}
                        onChange={(e) =>
                          edit((p) => {
                            p.sections[i].shade = Number(e.target.value);
                          })
                        }
                      />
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
                                  onChange={(e) =>
                                    update({ text: e.target.value })
                                  }
                                />
                              </label>
                            )}
                            {["image", "button", "video"].includes(b.type) && (
                              <label>
                                URL HTTPS
                                <input
                                  value={b.url}
                                  onChange={(e) =>
                                    update({ url: e.target.value })
                                  }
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
            </>
          )}
        </fieldset>
        <aside className={styles.canvas} aria-label="Prévia da landing page">
          <div className={styles.toolbar}>
            <strong>{clean ? "Prévia" : "Editor visual"}</strong>
            <div className={styles.actions}>
              <button
                title="Desfazer"
                aria-label="Desfazer"
                disabled={!past.current.length || busy}
                onClick={() => history(true)}
              >
                <Undo2 size={16} />
              </button>
              <button
                title="Refazer"
                aria-label="Refazer"
                disabled={!future.current.length || busy}
                onClick={() => history(false)}
              >
                <Redo2 size={16} />
              </button>
              <button aria-pressed={clean} onClick={() => setClean(!clean)}>
                {clean ? <Pencil size={15} /> : <Eye size={15} />}{" "}
                {clean ? "Editar página" : "Visualizar"}
              </button>
              <button aria-pressed={mobile} onClick={() => setMobile(!mobile)}>
                {mobile ? <Monitor size={15} /> : <Smartphone size={15} />}{" "}
                {mobile ? "Ver desktop" : "Ver celular"}
              </button>
            </div>
          </div>
          <div
            className={styles.screen}
            style={{ maxWidth: mobile ? 390 : undefined }}
          >
            <LandingView
              page={page}
              preview
              renderSectionTools={
                clean
                  ? undefined
                  : (index) => (
                      <>
                        <button
                          className={styles.sectionHandle}
                          onClick={() => editSection(page.sections[index].id)}
                        >
                          <Layers size={13} /> Seção {index + 1}
                        </button>
                        <div
                          role="group"
                          aria-label={`Ações da seção ${index + 1}`}
                          className={styles.sectionQuickActions}
                        >
                          <button
                            type="button"
                            title="Duplicar seção"
                            aria-label={`Duplicar seção ${index + 1}`}
                            disabled={busy || page.sections.length >= 40}
                            onClick={() => duplicateSection(index)}
                          >
                            <Copy size={15} />
                          </button>
                          <button
                            type="button"
                            title="Editar seção"
                            aria-label={`Editar seção ${index + 1}`}
                            disabled={busy}
                            onClick={() => editSection(page.sections[index].id)}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            title="Excluir seção"
                            aria-label={`Excluir seção ${index + 1}`}
                            disabled={busy}
                            onClick={() => deleteSection(index)}
                          >
                            <X size={16} />
                          </button>
                        </div>
                      </>
                    )
              }
              renderBlock={
                clean
                  ? undefined
                  : (b, si, ci, at, content) => (
                      <div
                        key={b.id}
                        className={styles.widget}
                        data-selected={selected === b.id}
                        draggable={!busy}
                        onDragStart={(e) =>
                          e.dataTransfer.setData(blockMime, b.id)
                        }
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => drop(e, si, ci, at)}
                        tabIndex={0}
                        aria-label={"Editar " + names[b.type]}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") pick(b.id, si, ci);
                        }}
                        onClick={() => pick(b.id, si, ci)}
                      >
                        {content}
                        {!b.url && ["image", "video"].includes(b.type) && (
                          <span>{names[b.type]} · Adicionar URL</span>
                        )}
                      </div>
                    )
              }
              renderColumnTools={
                clean
                  ? undefined
                  : (si, ci) => (
                      <button
                        className={styles.dropzone}
                        aria-label={`Adicionar à seção ${si + 1}, coluna ${ci + 1}`}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => drop(e, si, ci, Number.MAX_SAFE_INTEGER)}
                        onClick={() => {
                          setTarget({ section: si, column: ci });
                          setSelected("");
                          setTool("library");
                        }}
                        data-target={
                          tool === "library" &&
                          target.section === si &&
                          target.column === ci
                        }
                      >
                        <Plus size={14} /> Adicionar elemento
                      </button>
                    )
              }
            />
          </div>
          {!clean && (
            <div className={styles.layouts}>
              <strong>Adicionar seção</strong>
              {(
                [
                  ["1", "Uma coluna"],
                  ["1 1", "Duas colunas"],
                  ["3 2", "60 / 40"],
                  ["1 1 1", "Três colunas"],
                ] as const
              ).map(([layout, label]) => (
                <button
                  key={layout}
                  disabled={busy}
                  title={label}
                  aria-label={"Adicionar seção · " + label}
                  onClick={() => addLayout(layout)}
                >
                  <span
                    style={{
                      display: "grid",
                      gridTemplateColumns: layout
                        .split(" ")
                        .map((n) => n + "fr")
                        .join(" "),
                    }}
                  >
                    {layout.split(" ").map((_, i) => (
                      <i key={i} />
                    ))}
                  </span>
                  {label}
                </button>
              ))}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
