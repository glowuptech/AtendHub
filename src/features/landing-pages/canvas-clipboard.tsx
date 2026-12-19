"use client";
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import {
  Copy,
  ClipboardPaste,
  Paintbrush,
  CopyPlus,
  Trash2,
} from "lucide-react";
import {
  allSections,
  mobileDesign,
  cloneSection,
  duplicateBlock,
  names,
  type Block,
  type PageData,
  type Section,
} from "./model";
import styles from "./page.module.css";

type Source =
  { kind: "section"; value: Section } | { kind: "element"; value: Block };
type Target = { sectionId: string; column: number; elementId?: string };

function locate(page: PageData, target: Target) {
  const section = allSections(page).find((s) => s.id === target.sectionId);
  if (!section) return;
  const column = section.columns[target.column];
  if (!column) return;
  const element = column.find((b) => b.id === target.elementId);
  if (target.elementId && !element) return;
  const root = page.sections.find(
    (s) =>
      s.id === section.id ||
      s.columns.some((col) =>
        col.some((b) => b.type === "group" && b.inner.id === section.id),
      ),
  );
  if (!root) return;
  const owner = root.columns
    .flat()
    .find((b) => b.type === "group" && b.inner.id === section.id);
  const source: Source =
    element || owner
      ? { kind: "element", value: (element ?? owner)! }
      : { kind: "section", value: section };
  return { section, column, element, root, source };
}
function container(source: Source) {
  if (source.kind === "section") return source.value;
  if (source.value.type === "group") return source.value.inner;
}
function pasteStyle(source: Source, target: Source, mobile: boolean) {
  const from = container(source),
    to = container(target);
  if (from && to) {
    const {
      background,
      backdrop,
      hoverBackdrop,
      color,
      photo,
      shade,
      padding,
      margin,
      elementGap,
      columnGap,
      width,
      align,
      reverseMobile,
    } = mobile ? { ...from, ...from.mobileStyle } : from;
    const dest = mobile ? (to.mobileStyle ??= {}) : to;
    Object.assign(
      dest,
      structuredClone({
        background,
        backdrop,
        hoverBackdrop,
        color,
        photo,
        shade,
        padding,
        margin,
        elementGap,
        columnGap,
        width,
        align,
        reverseMobile,
      }),
    );
  } else if (source.kind === "element" && target.kind === "element") {
    if (mobile)
      target.value.mobileDesign = structuredClone(mobileDesign(source.value));
    else target.value.design = structuredClone(source.value.design);
  }
}
export function CanvasClipboard({
  mobile,
  page,
  enabled,
  edit,
  children,
  modifyElement,
  modifySection,
}: {
  page: PageData;
  enabled: boolean;
  mobile: boolean;
  edit: (fn: (p: PageData) => void) => void;
  children: ReactNode;
  modifyElement: (id: string, action: "duplicate" | "delete") => void;
  modifySection: (id: string, action: "duplicate" | "delete") => void;
}) {
  const [clipboard, setClipboard] = useState<Source>();
  const [menu, setMenu] = useState<{ target: Target; x: number; y: number }>();
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!menu) return;
    panel.current?.querySelector("button")?.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node)) setMenu(undefined);
    };
    const close = () => setMenu(undefined);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [menu]);
  function open(e: MouseEvent<HTMLDivElement>) {
    if (
      !enabled ||
      !(e.target instanceof HTMLElement || e.target instanceof SVGElement)
    )
      return;
    const hit = e.target;
    const section = hit.closest<HTMLElement>("[data-lp-section]");
    if (!section?.dataset.lpSection) return;
    e.preventDefault();
    const column = hit.closest<HTMLElement>("[data-lp-column]");
    const widget = hit.closest<HTMLElement>("[data-lp-widget]");
    trigger.current = hit.closest<HTMLElement>("button,[tabindex]") ?? section;
    setMenu({
      target: {
        sectionId: section.dataset.lpSection,
        column:
          column && section.contains(column)
            ? Number(column.dataset.lpColumn)
            : 0,
        elementId:
          widget && section.contains(widget)
            ? widget.dataset.lpWidget
            : undefined,
      },
      x: Math.max(0, Math.min(e.clientX, window.innerWidth - 212)),
      y: Math.max(0, Math.min(e.clientY, window.innerHeight - 213)),
    });
  }
  const at = menu && locate(page, menu.target);
  const pasteable =
    at &&
    clipboard &&
    (clipboard.kind === "section"
      ? page.sections.length < 40
      : at.column.length < 40 &&
        (clipboard.value.type !== "group" || at.root === at.section));
  function paste(style: boolean) {
    if (!menu || !clipboard) return;
    edit((p) => {
      const dest = locate(p, menu.target);
      if (!dest) return;
      if (style) pasteStyle(clipboard, dest.source, mobile);
      else if (clipboard.kind === "section")
        p.sections.splice(
          p.sections.indexOf(dest.root) + 1,
          0,
          cloneSection(clipboard.value),
        );
      else {
        const copy = duplicateBlock(clipboard.value);
        if (copy.type === "group")
          copy.inner = cloneSection(copy.inner) as typeof copy.inner;
        dest.column.splice(
          dest.element
            ? dest.column.indexOf(dest.element) + 1
            : dest.column.length,
          0,
          copy,
        );
      }
    });
    closeMenu();
  }
  function modify(action: "duplicate" | "delete") {
    if (!at) return;
    closeMenu();
    if (at.source.kind === "section") modifySection(at.source.value.id, action);
    else modifyElement(at.source.value.id, action);
  }
  const canDuplicate =
    at &&
    (at.source.kind === "section"
      ? page.sections.length < 40
      : at.root.columns
          .concat(at.section.columns)
          .some(
            (column) =>
              column.length < 40 &&
              column.some((b) => b.id === at.source.value.id),
          ));
  function closeMenu() {
    setMenu(undefined);
    trigger.current?.focus({ preventScroll: true });
  }
  return (
    <div onContextMenu={open}>
      {children}
      {enabled && menu && at && (
        <div
          className={styles.contextMenu}
          ref={panel}
          role="menu"
          aria-label="Ações de edição"
          style={{ left: menu.x, top: menu.y }}
          onContextMenu={(e) => e.preventDefault()}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setMenu(undefined);
          }}
          onKeyDown={(e) => {
            if (e.key === "Delete") {
              e.preventDefault();
              e.stopPropagation();
              if (!e.repeat) modify("delete");
              return;
            }
            if (e.key === "Escape") {
              e.preventDefault();
              closeMenu();
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const buttons = Array.from(
                e.currentTarget.querySelectorAll<HTMLButtonElement>(
                  "button:enabled",
                ),
              );
              buttons[
                (buttons.indexOf(document.activeElement as HTMLButtonElement) +
                  (e.key === "ArrowDown" ? 1 : -1) +
                  buttons.length) %
                  buttons.length
              ]?.focus();
            }
          }}
        >
          <strong>
            {at.source.kind === "section"
              ? "Seção"
              : names[at.source.value.type]}
          </strong>
          <button
            role="menuitem"
            onClick={() => {
              setClipboard(structuredClone(at.source));
              closeMenu();
            }}
          >
            <Copy size={15} />
            Copiar
          </button>
          <button
            role="menuitem"
            disabled={!pasteable}
            onClick={() => paste(false)}
          >
            <ClipboardPaste size={15} />
            Colar{clipboard?.kind === "section" ? " seção abaixo" : ""}
          </button>
          <button
            role="menuitem"
            disabled={
              !clipboard || !!container(clipboard) !== !!container(at.source)
            }
            onClick={() => paste(true)}
          >
            <Paintbrush size={15} />
            Colar estilo
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!canDuplicate}
            onClick={() => modify("duplicate")}
          >
            <CopyPlus size={15} />
            Duplicar
          </button>
          <button
            type="button"
            role="menuitem"
            className={styles.menuDanger}
            onClick={() => modify("delete")}
          >
            <Trash2 size={15} />
            Excluir
          </button>
        </div>
      )}
    </div>
  );
}
