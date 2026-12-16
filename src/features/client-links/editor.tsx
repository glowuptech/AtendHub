"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import useSWR from "swr";
import { ArrowDown, ArrowUp, Copy, ExternalLink, ImagePlus, Link2, Plus, Trash2, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useClientOrigin } from "@/features/client-domains/settings";
import { profileFonts } from "@/lib/profile-fonts";
import type { LinkPage, LinkPageMedia, LinkPageState } from "./model";
import { LinkPageView } from "./view";
import styles from "./links.module.css";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(body?.error || "Não foi possível carregar a página de links.");
  return body as T;
}

const colors = [
  ["background", "Fundo"], ["text", "Texto da página"], ["button", "Botão"], ["buttonText", "Texto do botão"],
] as const;

export function ClientLinkPageEditor({ clientId }: { clientId: string }) {
  const endpoint = `/api/clients/${clientId}/links`;
  const { data, error, mutate } = useSWR<LinkPageState>(endpoint, request<LinkPageState>, {
    revalidateOnFocus: false, shouldRetryOnError: false,
  });
  const origin = useClientOrigin(clientId);
  const [draft, setDraft] = useState<LinkPage>();
  const [newMedia, setNewMedia] = useState<LinkPageMedia>({});
  const [busy, setBusy] = useState("");
  const [status, setStatus] = useState("");
  const [problem, setProblem] = useState("");
  const [focusItem, setFocusItem] = useState<string>();
  useEffect(() => {
    if (focusItem) document.getElementById(`link-title-${focusItem}`)?.focus();
  }, [focusItem]);
  if (error) return <p role="alert">{error.message}</p>;
  if (!data) return <p role="status">Carregando página de links…</p>;

  const stored = data;
  const page = draft ?? stored.draft;
  const publicPath = stored.publishedSlug ? `/links/${stored.publishedSlug}` : null;
  const link = publicPath ? (origin || (typeof window === "undefined" ? "" : window.location.origin)) + publicPath : null;
  const media = Object.fromEntries((["avatar", "backgroundImage"] as const).map(field => [
    field, page[field] ? (newMedia[field] ?? stored.media[field]) : undefined,
  ])) as LinkPageMedia;
  const change = (patch: Partial<LinkPage>) => setDraft(previous => ({ ...(previous ?? stored.draft), ...patch }));
  const changeItem = (id: string, patch: { label?: string; url?: string }) =>
    change({ items: page.items.map(item => item.id === id ? { ...item, ...patch } : item) });
  function move(index: number, direction: number) {
    const destination = index + direction;
    if (destination < 0 || destination >= page.items.length) return;
    const items = [...page.items];
    [items[index], items[destination]] = [items[destination], items[index]];
    change({ items });
  }
  function add(type: "link" | "heading") {
    const id = crypto.randomUUID();
    const item = type === "link" ? { type, id, label: "", url: "" } as const : { type, id, label: "" } as const;
    change({ items: [...page.items, item] });
    setFocusItem(id);
  }
  async function save(action: "save" | "publish" | "unpublish") {
    setBusy(action);
    setProblem("");
    setStatus("");
    try {
      const next = await request<LinkPageState>(endpoint, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, revision: stored.revision, draft: page }),
      });
      await mutate(next, false);
      setDraft(undefined);
      setNewMedia({});
      setStatus({ save: "Rascunho salvo.", publish: "Página publicada.", unpublish: "Página retirada do ar." }[action]);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Não foi possível salvar.");
    } finally {
      setBusy("");
    }
  }
  async function upload(field: "avatar" | "backgroundImage", event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setBusy(field);
    setProblem("");
    try {
      const body = new FormData();
      body.set("image", file);
      const result = await request<{ id: string; url: string }>(endpoint, { method: "POST", body });
      setNewMedia(previous => ({ ...previous, [field]: result.url }));
      change({ [field]: result.id });
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Não foi possível enviar a imagem.");
    } finally {
      input.value = "";
      setBusy("");
    }
  }
  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setStatus("Link copiado.");
    } catch {
      setProblem("Não foi possível copiar. Use Abrir página para acessar o endereço.");
    }
  }

  return (
    <section className={styles.editor} aria-labelledby="client-links-title">
      <header className={styles.editorHeader}>
        <div>
          <h2 id="client-links-title">Links da bio</h2>
          <p>{stored.publishedSlug ? "Página publicada" : "Página ainda em rascunho"}</p>
        </div>
        <div className={styles.actions}>
          {link && <>
            <Button type="button" variant="ghost" onClick={copyLink}><Copy size={15} />Copiar link</Button>
            <Button asChild variant="outline"><a href={link} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} />Abrir página</a></Button>
          </>}
          <Button type="button" variant="outline" disabled={!!busy} onClick={() => void save("save")}>Salvar rascunho</Button>
          <Button type="button" disabled={!!busy} onClick={() => void save("publish")}>{busy === "publish" ? "Publicando…" : "Publicar página"}</Button>
        </div>
      </header>
      {(problem || status) && <p className={styles.feedback} role={problem ? "alert" : "status"}>{problem || status}</p>}

      <div className={styles.editorLayout}>
        <fieldset disabled={!!busy} className={styles.editorFields}>
          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <h3>Botões e categorias</h3>
              <div className={styles.actions}>
                <Button type="button" size="sm" variant="outline" disabled={page.items.length >= 40} onClick={() => add("heading")}><Type size={15} />Adicionar categoria</Button>
                <Button type="button" size="sm" disabled={page.items.length >= 40} onClick={() => add("link")}><Plus size={15} />Adicionar botão com link</Button>
              </div>
            </div>
            {!page.items.length && <p className={styles.editorHint}>Use Adicionar botão com link para incluir seu Instagram, WhatsApp ou outro endereço.</p>}
            {page.items.map((item, index) => (
              <div className={styles.item} key={item.id}>
                <div className={styles.itemTop}>
                  <span>{item.type === "link" ? <Link2 size={15} /> : <Type size={15} />}{item.type === "link" ? "Botão" : "Categoria"}</span>
                  <div className={styles.actions}>
                    <Button type="button" size="icon" variant="ghost" aria-label={`Subir item ${index + 1}`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={15} /></Button>
                    <Button type="button" size="icon" variant="ghost" aria-label={`Descer item ${index + 1}`} disabled={index === page.items.length - 1} onClick={() => move(index, 1)}><ArrowDown size={15} /></Button>
                    <Button type="button" size="icon" variant="ghost" aria-label={`Remover item ${index + 1}`} onClick={() => change({ items: page.items.filter(row => row.id !== item.id) })}><Trash2 size={15} /></Button>
                  </div>
                </div>
                <label>Título<input id={`link-title-${item.id}`} maxLength={100} value={item.label} onChange={e => changeItem(item.id, { label: e.target.value })} /></label>
                {item.type === "link" && <label>Link do botão (URL)<input type="url" maxLength={2048} placeholder="https://…" value={item.url} onChange={e => changeItem(item.id, { url: e.target.value })} /></label>}
              </div>
            ))}
          </section>

          <section className={styles.panel}>
            <h3>Perfil</h3>
            <label>Nome<input maxLength={100} value={page.name} onChange={e => change({ name: e.target.value })} /></label>
            <label>Arroba<input maxLength={60} placeholder="@seuperfil" value={page.handle} onChange={e => change({ handle: e.target.value })} /></label>
            <label>Descrição<textarea maxLength={450} rows={3} value={page.description} onChange={e => change({ description: e.target.value })} /></label>
            <label>Endereço público
              <span className={styles.slug}><span aria-hidden="true">/links/</span><input maxLength={63} value={page.slug}
                onChange={e => change({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} /></span>
            </label>
          </section>

          <section className={styles.panel}>
            <h3>Aparência</h3>
            <label>Fonte
              <select value={page.font} onChange={e => change({ font: e.target.value as LinkPage["font"] })}>
                {profileFonts.map(font => (
                  <option key={font} value={font}>{font === "system" ? "Sistema (moderna)" : font}</option>
                ))}
              </select>
            </label>
            <div className={styles.colors}>
              {colors.map(([key, title]) => <label key={key}><input type="color" value={page[key]}
                onChange={e => change({ [key]: e.target.value })} />{title}</label>)}
              <label>
                <input type="color" value={page.categoryText ?? page.text}
                  onChange={e => change({ categoryText: e.target.value })} />
                Texto das categorias
              </label>
              {page.categoryText !== null && (
                <Button type="button" size="sm" variant="ghost" onClick={() => change({ categoryText: null })}>
                  Usar a cor da página
                </Button>
              )}
            </div>
            <label>Formato dos botões
              <select value={page.shape} onChange={e => change({ shape: e.target.value as LinkPage["shape"] })}>
                <option value="pill">Totalmente arredondado</option>
                <option value="rounded">Cantos arredondados</option>
                <option value="square">Quadrado</option>
              </select>
            </label>
            <div className={styles.mediaFields}>
              {(["avatar", "backgroundImage"] as const).map(field => (
                <div key={field} className={styles.mediaField}>
                  <label><ImagePlus size={16} />{field === "avatar" ? "Foto do perfil" : "Foto de fundo"}
                    <input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => void upload(field, event)} />
                  </label>
                  {page[field] && <Button type="button" size="sm" variant="ghost" onClick={() => change({ [field]: null })}>Remover foto</Button>}
                </div>
              ))}
            </div>
          </section>

          {stored.publishedSlug && (
            <Button type="button" variant="ghost" onClick={() => void save("unpublish")}>Retirar do ar</Button>
          )}
        </fieldset>
        <aside className={styles.preview} aria-label="Prévia da página de links">
          <h3>Prévia da página</h3>
          <LinkPageView page={page} media={media} preview />
        </aside>
      </div>
    </section>
  );
}
