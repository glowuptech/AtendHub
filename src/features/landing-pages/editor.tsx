"use client";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { useClientOrigin } from "@/features/client-domains/settings";
import { profileFonts } from "@/lib/profile-fonts";
import {
  allSections,
  defaultLandingAccent,
  anchorsOn,
  duplicateBlock,
  cloneSection,
  layouts,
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
  Menu,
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
import { HeaderEditor } from "./header-editor";
import { newLandingHeader } from "./header-model";
import { BackgroundEditor } from "./background-editor";
import { getBackground } from "./background-style";
import { createClient } from "@/lib/supabase/client";
import { landingVideoBucket, landingVideoLimit } from "./video-upload";
import { ColorPicker } from "./color-picker";
import { NumericStyle, StyleSections } from "./inspector-controls";
import { SpacingControl } from "./spacing-control";
import { ImageField, type UploadImage } from "./image-field";
import { deviceMark, DeviceSettings } from "./responsive";
import { CanvasClipboard } from "./canvas-clipboard";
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
    [saving, setBusy] = useState(false),
    [uploading, setUploading] = useState(false),
    [notice, notify] = useState(""),
    [mobile, setMobile] = useState(false);
  const busy = saving || uploading;
  const [template, setTemplate] = useState("Serviço");
  const [tool, setTool] = useState<
    "library" | "structure" | "page" | "element" | "header"
  >("library");
  const [selected, setSelected] = useState("");
  const [target, setTarget] = useState({ sectionId: "", column: 0 });
  const [clean, setClean] = useState(false);
  const past = useRef<PageData[]>([]),
    future = useRef<PageData[]>([]);
  const page = entry?.draft;
  const dialog = useRef<HTMLDialogElement>(null);
  const editing = !!entry;
  useEffect(() => {
    if (!editing) return;
    const modal = dialog.current;
    if (!modal) return;
    modal.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      modal.close();
      document.body.style.overflow = overflow;
    };
  }, [editing]);
  useEffect(() => {
    if (!editing || !dirty) return;
    const preventExit = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", preventExit);
    return () => window.removeEventListener("beforeunload", preventExit);
  }, [editing, dirty]);

  function closeEditor() {
    if (busy) return;
    if (!dirty || window.confirm("Sair e descartar alterações pendentes?"))
      setEntry(null);
  }
  function open(e: Entry) {
    setMobile(false);
    setEntry(e);
    setSelected("");
    setTool("library");
    setClean(false);
    setTarget({ sectionId: e.draft.sections[0]?.id ?? "", column: 0 });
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
  const uploadImage: UploadImage = async (file, apply) => {
    if (busy) return;
    if (file.size > 4 * 1024 * 1024) {
      notify("A imagem deve ter até 4 MB.");
      return;
    }
    setUploading(true);
    notify("");
    try {
      const form = new FormData();
      form.set("image", file);
      const response = await fetch(
        "/api/clients/" + clientId + "/landing-images",
        { method: "POST", body: form },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.url)
        throw new Error(
          body?.error || "Não foi possível enviar a imagem. Tente novamente.",
        );
      apply(body.url);
      notify("Imagem adicionada. Salve as alterações.");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Falha ao enviar a imagem.",
      );
    } finally {
      setUploading(false);
    }
  };
  const uploadVideo: UploadImage = async (file, apply) => {
    if (busy) return;
    if (
      file.size > landingVideoLimit ||
      !["video/mp4", "video/webm"].includes(file.type)
    ) {
      notify("Selecione um vídeo MP4 ou WebM de até 50 MB.");
      return;
    }
    setUploading(true);
    notify("Enviando vídeo…");
    try {
      const ticket = await request(
        "/api/clients/" + clientId + "/landing-video-upload",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: file.type, size: file.size }),
        },
      );
      const result = await createClient()
        .storage.from(landingVideoBucket)
        .uploadToSignedUrl(ticket.path, ticket.token, file, {
          contentType: file.type,
          cacheControl: "31536000",
        });
      if (result.error)
        throw Error("Não foi possível enviar o vídeo ao Storage.");
      apply(ticket.url);
      notify("Vídeo adicionado. Salve as alterações.");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Falha ao enviar o vídeo.",
      );
    } finally {
      setUploading(false);
    }
  };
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
  const sections = allSections(page);
  const targetIndex = Math.max(
    0,
    sections.findIndex((s) => s.id === target.sectionId),
  );
  const current = sections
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
    setTarget({ sectionId: sections[section]?.id ?? "", column });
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
      const available = allSections(p);
      const si = Math.min(section, available.length - 1),
        ci = Math.min(column, available[si].columns.length - 1);
      const dest = available[si].columns[ci];
      const moving =
        moveId &&
        available.flatMap((s) => s.columns.flat()).find((b) => b.id === moveId);
      if (
        si >= p.sections.length &&
        (type === "group" || (moving && moving.type === "group"))
      )
        return;
      let block: Block | undefined;
      if (type) block = element(type, names[type]);
      else
        for (const sec of allSections(p))
          for (const col of sec.columns) {
            const old = col.findIndex((b) => b.id === moveId);
            if (old >= 0) {
              if (col === dest && old < index) index--;
              [block] = col.splice(old, 1);
            }
          }
      if (block) {
        dest.splice(index, 0, block);
        if (block.type === "group") editSection(block.inner.id);
        else pick(block.id, si, ci);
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
      setTarget({ sectionId: p.sections[p.sections.length - 1].id, column: 0 });
      setSelected("");
      setTool("library");
    });
  }
  function editSection(id: string) {
    setSelected("");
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
  function sectionLabel(index: number) {
    const roots = page?.sections.length ?? 0;
    return index < roots
      ? "seção " + (index + 1)
      : "bloco " + (index - roots + 1);
  }
  function duplicateSection(index: number) {
    edit((p) => {
      if (index < p.sections.length) {
        const copy = cloneSection(p.sections[index]);
        p.sections.splice(index + 1, 0, copy);
        setTarget({ sectionId: copy.id, column: 0 });
      } else {
        const inner = allSections(p)[index];
        for (const col of p.sections.flatMap((s) => s.columns)) {
          const at = col.findIndex(
            (b) => b.type === "group" && b.inner === inner,
          );
          const b = col[at];
          if (b?.type === "group") {
            const copy = cloneSection(inner);
            setTarget({ sectionId: copy.id, column: 0 });
            col.splice(at + 1, 0, {
              ...b,
              id: crypto.randomUUID(),
              inner: copy as typeof b.inner,
            });
            break;
          }
        }
      }
    });
    setSelected("");
    setTool("library");
  }
  function deleteSection(index: number) {
    const label =
      index < (page?.sections.length ?? 0)
        ? "a seção " + (index + 1)
        : "o bloco";
    if (!window.confirm(`Excluir ${label}?`)) return;
    if (
      !window.confirm(
        `Confirmar exclusão? Todos os elementos também serão excluídos.`,
      )
    )
      return;
    edit((p) => {
      if (index < p.sections.length) p.sections.splice(index, 1);
      else {
        const inner = allSections(p)[index];
        for (const root of p.sections)
          root.columns = root.columns.map((col) =>
            col.filter((b) => b.type !== "group" || b.inner !== inner),
          );
      }
    });
    setTarget({ sectionId: "", column: 0 });
    setSelected("");
    setTool("library");
  }
  function modifyElement(
    id: string,
    action: "duplicate" | "delete",
    ask = true,
  ) {
    if (busy || clean) return;
    const block = sections
      .flatMap((s) => s.columns.flat())
      .find((b) => b.id === id);
    if (!block) return;
    if (
      action === "delete" &&
      ask &&
      !window.confirm(
        `Excluir ${names[block.type].toLowerCase()}${block.type === "group" ? " e seu conteúdo" : ""}?`,
      )
    )
      return;
    edit((p) => {
      for (const section of allSections(p))
        for (const column of section.columns) {
          const index = column.findIndex((b) => b.id === id);
          if (index < 0) continue;
          if (action === "delete") {
            column.splice(index, 1);
            if (selected === id || block.type === "group") {
              setSelected("");
              setTool("library");
            }
          } else if (column.length < 40) {
            const copy = duplicateBlock(column[index]);
            if (copy.type === "group")
              copy.inner = cloneSection(copy.inner) as typeof copy.inner;
            column.splice(index + 1, 0, copy);
            setTarget({
              sectionId: section.id,
              column: section.columns.indexOf(column),
            });
            if (copy.type === "group") editSection(copy.inner.id);
            else setTool("element");
            setSelected(copy.id);
          }
          return;
        }
    });
  }
  function modifySection(id: string, action: "duplicate" | "delete") {
    const index = page?.sections.findIndex((s) => s.id === id) ?? -1;
    if (index < 0 || busy || clean) return;
    if (action === "delete") deleteSection(index);
    else if (page && page.sections.length < 40) duplicateSection(index);
  }
  function moveSection(from: number, to: number) {
    edit((p) => {
      const [s] = p.sections.splice(from, 1);
      p.sections.splice(to, 0, s);
    });
  }
  return (
    <dialog
      ref={dialog}
      className={styles.editorDialog}
      aria-label="Montador de landing pages"
      onKeyDown={(event) => {
        if (
          event.key !== "Delete" ||
          event.repeat ||
          !selected ||
          busy ||
          clean ||
          event.defaultPrevented
        )
          return;
        if (
          event.target instanceof Element &&
          (event.target.closest("dialog") !== event.currentTarget ||
            event.target.closest(
              'input,textarea,select,[contenteditable],[role="dialog"]:not(dialog)',
            ))
        )
          return;
        event.preventDefault();
        modifyElement(selected, "delete");
      }}
      onCancel={(event) => {
        event.preventDefault();
        closeEditor();
      }}
    >
      <section
        aria-label="Editor de landing page"
        className={styles.studio + " " + styles.fullEditor}
      >
        <header className={styles.editorBar}>
          <div className={styles.editorIdentity}>
            <button type="button" disabled={busy} onClick={closeEditor}>
              ← Páginas
            </button>
            <div className={styles.editorTitle}>
              <strong title={page.name}>
                {page.name.trim() || "Rascunho sem nome"}
              </strong>
              <span role="status">
                {uploading
                  ? "Enviando mídia…"
                  : saving
                    ? "Salvando…"
                    : notice ||
                      (dirty ? "Alterações pendentes" : "Versão salva")}
              </span>
            </div>
          </div>
          <div className={styles.editorPreviewActions}>
            <div
              className={styles.editorHistory}
              aria-label="Histórico"
              role="group"
            >
              <button
                type="button"
                title="Desfazer"
                aria-label="Desfazer"
                disabled={!past.current.length || busy}
                onClick={() => history(true)}
              >
                <Undo2 size={17} />
              </button>
              <button
                type="button"
                title="Refazer"
                aria-label="Refazer"
                disabled={!future.current.length || busy}
                onClick={() => history(false)}
              >
                <Redo2 size={17} />
              </button>
            </div>
            <div
              className={styles.devicePicker}
              aria-label="Dispositivo de prévia"
              role="group"
            >
              <button
                type="button"
                aria-pressed={!mobile}
                aria-label="Ver desktop"
                title="Ver desktop"
                onClick={() => setMobile(false)}
              >
                <Monitor size={17} />
              </button>
              <button
                type="button"
                aria-pressed={mobile}
                aria-label="Ver celular"
                title="Ver celular"
                onClick={() => setMobile(true)}
              >
                <Smartphone size={17} />
              </button>
            </div>
            <button
              type="button"
              aria-pressed={clean}
              onClick={() => setClean(!clean)}
            >
              {clean ? <Pencil size={16} /> : <Eye size={16} />}{" "}
              {clean ? "Editar página" : "Visualizar"}
            </button>
          </div>
          <div className={styles.editorPublishActions}>
            {entry.published_slug && (
              <a
                href={(origin || "") + "/lp/" + entry.published_slug}
                target="_blank"
                rel="noreferrer"
              >
                Abrir publicada
              </a>
            )}
            <button type="button" disabled={busy} onClick={() => save("save")}>
              Salvar rascunho
            </button>
            <button
              type="button"
              disabled={busy}
              className={styles.primary}
              onClick={() => save("publish")}
            >
              Publicar
            </button>
          </div>
        </header>
        <div className={styles.workspace}>
          <fieldset disabled={busy} className={styles.panel}>
            <nav aria-label="Ferramentas do editor" className={styles.toolnav}>
              {(
                [
                  ["library", "Elementos", LayoutGrid],
                  ["structure", "Estrutura", Layers],
                  ["page", "Página", Settings2],
                  ["header", "Cabeçalho", Menu],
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
                  nested={
                    targetIndex >= page.sections.length &&
                    page.sections.length > 0
                  }
                  insert={(type) =>
                    place(
                      targetIndex,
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
                            sectionId: p.sections[p.sections.length - 1].id,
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
                anchors={anchorsOn(page)}
                mobile={mobile}
                uploadImage={uploadImage}
                clientId={clientId}
                key={current.id}
                block={current}
                change={(patch) =>
                  edit((p) => {
                    const b = allSections(p)
                      .flatMap((s) => s.columns.flat())
                      .find((b) => b.id === selected);
                    if (b) Object.assign(b, patch);
                  })
                }
                duplicate={() => modifyElement(selected, "duplicate")}
                remove={() => modifyElement(selected, "delete", false)}
              />
            )}
            {tool === "header" && (
              <HeaderEditor
                value={page.header}
                name={page.name}
                anchors={anchorsOn(page)}
                clientId={clientId}
                uploadImage={uploadImage}
                create={() =>
                  edit((p) => {
                    p.header = newLandingHeader(p.name);
                  })
                }
                change={(patch) =>
                  edit((p) => {
                    if (p.header) Object.assign(p.header, patch);
                  })
                }
                remove={() => {
                  if (window.confirm("Remover o cabeçalho desta página?"))
                    edit((p) => {
                      delete p.header;
                    });
                }}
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
                  <DeviceSettings
                    mobile={mobile}
                    values={page.mobileTheme}
                    reset={(k) =>
                      edit((p) => {
                        delete p.mobileTheme?.[k];
                      })
                    }
                  />
                  <label>
                    <span>
                      Fonte{deviceMark(mobile, page.mobileTheme?.font)}
                    </span>
                    <select
                      value={(mobile && page.mobileTheme?.font) || page.font}
                      onChange={(e) =>
                        edit((p) => {
                          if (mobile)
                            p.mobileTheme = {
                              ...p.mobileTheme,
                              font: e.target.value as PageData["font"],
                            };
                          else p.font = e.target.value as PageData["font"];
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
                  <ColorPicker
                    label="Cor dos botões"
                    value={
                      mobile
                        ? (page.mobileTheme?.accent ?? page.accent)
                        : page.accent
                    }
                    fallback={defaultLandingAccent}
                    mark={deviceMark(mobile, page.mobileTheme?.accent)}
                    change={(accent) =>
                      edit((p) => {
                        if (mobile)
                          p.mobileTheme = { ...p.mobileTheme, accent };
                        else p.accent = accent;
                      })
                    }
                    reset={() =>
                      edit((p) => {
                        if (mobile) delete p.mobileTheme?.accent;
                        else p.accent = defaultLandingAccent;
                      })
                    }
                  />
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
                {sections.map((base, i) => {
                  const s = mobile
                    ? {
                        ...base,
                        ...base.mobileStyle,
                        layout: base.mobileStyle?.layout ?? "1",
                      }
                    : base;
                  const mark = (k: keyof NonNullable<Section["mobileStyle"]>) =>
                    deviceMark(mobile, base.mobileStyle?.[k]);
                  function updateStyle(
                    patch: NonNullable<Section["mobileStyle"]>,
                  ) {
                    edit((p) => {
                      const dest = allSections(p)[i];
                      if (mobile) {
                        const next = { ...dest.mobileStyle, ...patch };
                        for (const k of Object.keys(
                          next,
                        ) as (keyof typeof next)[])
                          if (next[k] === undefined) delete next[k];
                        dest.mobileStyle = next;
                      } else Object.assign(dest, patch);
                    });
                  }
                  return (
                    <details
                      key={s.id}
                      id={"lp-section-" + s.id}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        const id = e.dataTransfer.getData(
                          "application/x-landing-section",
                        );
                        const from = page.sections.findIndex(
                          (v) => v.id === id,
                        );
                        if (from >= 0 && i < page.sections.length)
                          moveSection(from, i);
                      }}
                    >
                      <summary
                        draggable={i < page.sections.length}
                        onDragStart={(e) =>
                          e.dataTransfer.setData(
                            "application/x-landing-section",
                            s.id,
                          )
                        }
                      >
                        {i < page.sections.length
                          ? "Seção " + (i + 1)
                          : "Bloco " + (i - page.sections.length + 1)}{" "}
                        · {s.columns.length}{" "}
                        {s.columns.length === 1 ? "coluna" : "colunas"}
                      </summary>
                      <div className={styles.actions}>
                        <button
                          hidden={i >= page.sections.length}
                          disabled={!i}
                          onClick={() => moveSection(i, i - 1)}
                        >
                          Subir
                        </button>
                        <button
                          hidden={i >= page.sections.length}
                          disabled={i === page.sections.length - 1}
                          onClick={() => moveSection(i, i + 1)}
                        >
                          Descer
                        </button>
                        <button onClick={() => deleteSection(i)}>
                          {i < page.sections.length
                            ? "Excluir seção"
                            : "Excluir bloco"}
                        </button>
                      </div>
                      <fieldset>
                        <legend>Visibilidade</legend>
                        {(["hideDesktop", "hideMobile"] as const).map((k) => (
                          <label key={k}>
                            <input
                              type="checkbox"
                              checked={!!base[k]}
                              onChange={(e) =>
                                edit((p) => {
                                  allSections(p)[i][k] = e.target.checked;
                                })
                              }
                            />{" "}
                            {k === "hideDesktop"
                              ? "Ocultar no desktop"
                              : "Ocultar no celular"}
                          </label>
                        ))}
                      </fieldset>
                      <DeviceSettings
                        mobile={mobile}
                        values={base.mobileStyle}
                        reset={(k) => updateStyle({ [k]: undefined })}
                      />
                      <StyleSections
                        sections={[
                          {
                            label: "Layout",
                            content: (
                              <>
                                {" "}
                                <label>
                                  <span>Divisão{mark("layout")}</span>
                                  <select
                                    value={s.layout}
                                    onChange={(e) =>
                                      mobile
                                        ? updateStyle({
                                            layout: e.target
                                              .value as Section["layout"],
                                          })
                                        : edit((p) => {
                                            const section = allSections(p)[i];
                                            section.layout = e.target
                                              .value as Section["layout"];
                                            const n =
                                              section.layout.split(" ").length;
                                            const overflow = section.columns
                                              .splice(n)
                                              .flat();
                                            section.columns[n - 1]?.push(
                                              ...overflow,
                                            );
                                            while (section.columns.length < n)
                                              section.columns.push([]);
                                          })
                                    }
                                  >
                                    {layouts.map(([v, l]) => (
                                      <option key={v} value={v}>
                                        {l}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <label>
                                  <span>Alinhamento{mark("align")}</span>
                                  <select
                                    value={s.align}
                                    onChange={(e) =>
                                      updateStyle({
                                        align: e.target
                                          .value as Section["align"],
                                      })
                                    }
                                  >
                                    <option value="left">Esquerda</option>
                                    <option value="center">Centro</option>
                                    <option value="right">Direita</option>
                                  </select>
                                </label>
                                <NumericStyle
                                  label="Espaçamento vertical"
                                  min={-160}
                                  max={160}
                                  fallback={56}
                                  value={s.padding}
                                  mark={mark("padding")}
                                  change={(padding) =>
                                    updateStyle({
                                      padding:
                                        padding ?? (mobile ? undefined : 56),
                                    })
                                  }
                                />
                                <NumericStyle
                                  label="Espaço entre elementos"
                                  min={0}
                                  max={120}
                                  fallback={16}
                                  value={s.elementGap}
                                  mark={mark("elementGap")}
                                  change={(elementGap) =>
                                    updateStyle({ elementGap })
                                  }
                                />
                                <NumericStyle
                                  label="Espaço entre colunas"
                                  min={0}
                                  max={120}
                                  fallback={28}
                                  value={s.columnGap}
                                  mark={mark("columnGap")}
                                  change={(columnGap) =>
                                    updateStyle({ columnGap })
                                  }
                                />
                                <SpacingControl
                                  title="Margem da seção"
                                  min={-1000}
                                  value={s.margin}
                                  mark={mark("margin")}
                                  onChange={(margin) => updateStyle({ margin })}
                                />
                                <label>
                                  <span>
                                    Largura máxima · {s.width}px{mark("width")}
                                  </span>
                                  <input
                                    type="range"
                                    min="320"
                                    max="1600"
                                    value={s.width}
                                    onChange={(e) =>
                                      updateStyle({
                                        width: Number(e.target.value),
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
                                        updateStyle({
                                          reverseMobile: e.target.checked,
                                        })
                                      }
                                    />
                                    Inverter colunas no celular
                                  </label>
                                )}
                              </>
                            ),
                          },
                          {
                            label: "Fundo e cores",
                            content: (
                              <>
                                {" "}
                                <BackgroundEditor
                                  normal={getBackground(base, mobile)!}
                                  hover={getBackground(base, mobile, true)}
                                  uploadImage={uploadImage}
                                  uploadVideo={uploadVideo}
                                  change={(hover, value) =>
                                    updateStyle(
                                      hover
                                        ? {
                                            hoverBackdrop: mobile
                                              ? (value ?? null)
                                              : value,
                                          }
                                        : { backdrop: value },
                                    )
                                  }
                                />
                                <ColorPicker
                                  label="Cor do texto"
                                  value={s.color}
                                  fallback="#18313c"
                                  mark={mark("color")}
                                  change={(color) => updateStyle({ color })}
                                  reset={() =>
                                    updateStyle({
                                      color: mobile ? undefined : "#18313c",
                                    })
                                  }
                                />
                              </>
                            ),
                          },
                        ]}
                      />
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
                            place(i, j, Number.MAX_SAFE_INTEGER, undefined, id);
                          }}
                        >
                          <legend>Coluna {j + 1}</legend>
                          {col.map((b, k) => {
                            const update = (patch: Partial<Block>) =>
                              edit((p) =>
                                Object.assign(
                                  allSections(p)[i].columns[j][k],
                                  patch,
                                ),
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
                                  {names[b.type]} ·{" "}
                                  {b.type === "anchor"
                                    ? b.anchorName || "Sem nome"
                                    : b.text.slice(0, 25)}
                                </summary>
                                {![
                                  "group",
                                  "divider",
                                  "spacer",
                                  "anchor",
                                ].includes(b.type) && (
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
                                {(b.type === "anchor" ||
                                  b.type === "button") && (
                                  <button
                                    type="button"
                                    onClick={() => pick(b.id, i, j)}
                                  >
                                    {b.type === "anchor"
                                      ? "Editar âncora"
                                      : "Editar botão"}
                                  </button>
                                )}
                                {b.type === "image" && (
                                  <ImageField
                                    label="Imagem do elemento"
                                    value={b.url}
                                    upload={uploadImage}
                                    change={(url) => update({ url })}
                                  />
                                )}
                                {(b.type === "video" ||
                                  (b.type === "button" && !b.buttonTarget)) && (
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
                                          event: e.target
                                            .value as Block["event"],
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
                                        const a = allSections(p)[i].columns[j];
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
                                        const a = allSections(p)[i].columns[j];
                                        a.splice(k + 1, 0, ...a.splice(k, 1));
                                      })
                                    }
                                  >
                                    Descer
                                  </button>
                                  <button
                                    onClick={() =>
                                      b.type === "group"
                                        ? deleteSection(
                                            sections.indexOf(b.inner),
                                          )
                                        : edit((p) => {
                                            allSections(p)[i].columns[j].splice(
                                              k,
                                              1,
                                            );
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
                            aria-label={
                              "Adicionar elemento à coluna " + (j + 1)
                            }
                            value=""
                            onChange={(e) => {
                              const t = e.target.value as Block["type"];
                              edit((p) => {
                                allSections(p)[i].columns[j].push(
                                  element(t, names[t]),
                                );
                              });
                            }}
                          >
                            <option value="" disabled>
                              + Adicionar elemento
                            </option>
                            {Object.entries(names)
                              .filter(
                                ([key]) =>
                                  key !== "group" || i < page.sections.length,
                              )
                              .map(([v, l]) => (
                                <option key={v} value={v}>
                                  {l}
                                </option>
                              ))}
                          </select>
                        </fieldset>
                      ))}
                    </details>
                  );
                })}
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
            <div
              className={styles.screen}
              style={{ maxWidth: mobile ? 390 : undefined }}
            >
              <CanvasClipboard
                mobile={mobile}
                key={entry.id}
                page={page}
                enabled={!clean && !busy}
                edit={edit}
                modifyElement={modifyElement}
                modifySection={modifySection}
              >
                <LandingView
                  mobile={mobile}
                  page={page}
                  preview
                  renderSectionTools={
                    clean
                      ? undefined
                      : (index) => (
                          <>
                            <button
                              className={styles.sectionHandle}
                              onClick={(e) => {
                                e.stopPropagation();
                                editSection(sections[index].id);
                              }}
                            >
                              <Layers size={13} />{" "}
                              {index < page.sections.length
                                ? "Seção " + (index + 1)
                                : "Bloco"}
                            </button>
                            <div
                              role="group"
                              aria-label={`Ações ${index < page.sections.length ? "da" : "do"} ${sectionLabel(index)}`}
                              className={styles.sectionQuickActions}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                title={`Duplicar ${sectionLabel(index)}`}
                                aria-label={`Duplicar ${sectionLabel(index)}`}
                                disabled={
                                  busy ||
                                  (index < page.sections.length &&
                                    page.sections.length >= 40)
                                }
                                onClick={() => duplicateSection(index)}
                              >
                                <Copy size={15} />
                              </button>
                              <button
                                type="button"
                                title={`Editar ${sectionLabel(index)}`}
                                aria-label={`Editar ${sectionLabel(index)}`}
                                disabled={busy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  editSection(sections[index].id);
                                }}
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                title={`Excluir ${sectionLabel(index)}`}
                                aria-label={`Excluir ${sectionLabel(index)}`}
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
                            data-lp-widget={b.id}
                            className={styles.widget}
                            data-selected={selected === b.id}
                            draggable={!busy}
                            onDragStart={(e) => {
                              e.stopPropagation();
                              e.dataTransfer.setData(blockMime, b.id);
                            }}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => drop(e, si, ci, at)}
                            tabIndex={0}
                            aria-label={"Editar " + names[b.type]}
                            onKeyDown={(e) => {
                              if (
                                e.key === "Enter" &&
                                e.target === e.currentTarget
                              ) {
                                e.stopPropagation();
                                if (b.type === "group") {
                                  editSection(b.inner.id);
                                  setSelected(b.id);
                                } else pick(b.id, si, ci);
                              }
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (b.type === "group") {
                                editSection(b.inner.id);
                                setSelected(b.id);
                              } else pick(b.id, si, ci);
                            }}
                          >
                            {content}
                            {b.type === "anchor" && (
                              <span className={styles.anchorBadge}>
                                Âncora
                                {b.anchorName
                                  ? " · #" + b.anchorName
                                  : " sem nome"}
                              </span>
                            )}
                            {!b.url && ["image", "video"].includes(b.type) && (
                              <span>
                                {names[b.type]} ·{" "}
                                {b.type === "image"
                                  ? "Enviar imagem"
                                  : "Adicionar URL"}
                              </span>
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
                            aria-label={`Adicionar ${si < page.sections.length ? "à seção " + (si + 1) : "ao bloco " + (si - page.sections.length + 1)}, coluna ${ci + 1}`}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) =>
                              drop(e, si, ci, Number.MAX_SAFE_INTEGER)
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              setTarget({
                                sectionId: sections[si].id,
                                column: ci,
                              });
                              setSelected("");
                              setTool("library");
                            }}
                            data-target={
                              tool === "library" &&
                              targetIndex === si &&
                              target.column === ci
                            }
                          >
                            <Plus size={14} aria-hidden="true" />{" "}
                            <span>Adicionar elemento</span>
                          </button>
                        )
                  }
                />
              </CanvasClipboard>
            </div>
            {!clean && (
              <div className={styles.layouts}>
                <strong>Adicionar seção</strong>
                {layouts.map(([layout, label]) => (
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
    </dialog>
  );
}
