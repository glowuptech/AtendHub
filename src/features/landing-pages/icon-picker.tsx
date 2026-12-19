"use client";

import { useEffect, useRef, useState } from "react";
import { Shapes, Search, X } from "lucide-react";
import {
  ButtonIcon,
  iconCatalog,
  iconGroups,
  iconName,
  type ButtonIconName,
} from "./button-icons";
import { buttonIcons } from "./button-targets";
import styles from "./page.module.css";

type Category = keyof typeof iconGroups | "all";
const categories = Object.entries({ all: "Todos", ...iconGroups }) as [
  Category,
  string,
][];
const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function IconPicker({
  value,
  change,
}: {
  value?: ButtonIconName;
  change: (value?: ButtonIconName) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.iconPicker}>
      <span>Ícone</span>
      <div className={styles.iconPickerActions}>
        <button
          type="button"
          disabled={!value}
          title="Remover ícone"
          aria-label="Remover ícone"
          onClick={() => change(undefined)}
        >
          <X size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          {value ? (
            <ButtonIcon name={value} />
          ) : (
            <Shapes size={16} aria-hidden="true" />
          )}
          {value ? iconName(value) : "Selecionar ícone"}
        </button>
      </div>
      {open && (
        <IconLibrary
          value={value}
          close={() => setOpen(false)}
          apply={(icon) => {
            change(icon);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

function IconLibrary({
  value,
  close,
  apply,
}: {
  value?: ButtonIconName;
  close: () => void;
  apply: (value: ButtonIconName) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState(value);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category>("all");
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    search.current?.focus();
    return () => {
      element.close();
    };
  }, []);
  const term = fold(query.trim());
  const filtered = buttonIcons.filter((icon) => {
    const [, label, group] = iconCatalog[icon];
    return (
      (category === "all" || category === group) &&
      (fold(label).includes(term) || icon.includes(term))
    );
  });
  return (
    <dialog
      ref={dialog}
      className={styles.iconLibrary}
      aria-label="Biblioteca de ícones"
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
    >
      <div className={styles.iconLibraryContent}>
        <header>
          <Shapes size={20} aria-hidden="true" />
          <h2>Biblioteca de ícones</h2>
          <button type="button" aria-label="Fechar biblioteca" onClick={close}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <label className={styles.iconSearch}>
          <Search size={17} aria-hidden="true" />
          <input
            ref={search}
            type="search"
            aria-label="Buscar ícones"
            placeholder="Buscar por nome"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <div
          className={styles.iconFilters}
          role="group"
          aria-label="Categorias de ícones"
        >
          {categories.map(([key, label]) => (
            <button
              type="button"
              key={key}
              aria-pressed={category === key}
              onClick={() => setCategory(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className={styles.iconResults}>
          {filtered.length ? (
            <div className={styles.iconTiles}>
              {filtered.map((icon) => (
                <button
                  type="button"
                  key={icon}
                  aria-pressed={selected === icon}
                  onClick={() => setSelected(icon)}
                >
                  <ButtonIcon name={icon} />
                  <span>{iconName(icon)}</span>
                </button>
              ))}
            </div>
          ) : (
            <p role="status">Nenhum ícone encontrado.</p>
          )}
        </div>
        <footer>
          <span>
            {selected && (
              <>
                <ButtonIcon name={selected} />
                {iconName(selected)}
              </>
            )}
          </span>
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button
            type="button"
            className={styles.primary}
            disabled={!selected}
            onClick={() => {
              if (selected) apply(selected);
            }}
          >
            Inserir ícone
          </button>
        </footer>
      </div>
    </dialog>
  );
}
