import type { CSSProperties } from "react";
import { ArrowUpRight } from "lucide-react";
import { profileFontFamily } from "@/lib/profile-fonts";
import { isPublicLink, type LinkPage, type LinkPageMedia } from "./model";
import styles from "./links.module.css";

export function LinkPageView({ page, media, preview = false }: {
  page: LinkPage;
  media: LinkPageMedia;
  preview?: boolean;
}) {
  const style = {
    "--page-background": page.background,
    "--page-text": page.text,
    "--category-text": page.categoryText ?? page.text,
    fontFamily: page.font === "system" ? undefined : profileFontFamily(page.font),
    "--link-background": page.button,
    "--link-text": page.buttonText,
    "--link-radius": { pill: "999px", rounded: "14px", square: "0px" }[page.shape],
  } as CSSProperties;
  const name = page.name || (preview ? "Nome do perfil" : "");
  const initials = name.split(/\s+/).slice(0, 2).map(word => word[0]).join("").toLocaleUpperCase("pt-BR");

  return (
    <div className={`${styles.profile} ${preview ? styles.profilePreview : ""}`} style={style}>
      {media.backgroundImage && <img className={styles.backgroundImage} src={media.backgroundImage} alt="" />}
      <div className={styles.profileContent}>
        <header className={styles.profileHeader}>
          {media.avatar ? <img className={styles.profileAvatar} src={media.avatar} alt="" /> : (
            <div aria-hidden="true" className={styles.profileInitials}>{initials}</div>
          )}
          <h1>{name}</h1>
          {page.handle && <span className={styles.handle}>{page.handle.startsWith("@") ? page.handle : "@" + page.handle}</span>}
          {page.description && <p className={styles.description}>{page.description}</p>}
        </header>
        <div className={styles.profileLinks}>
          {page.items.map(item => {
            if (item.type === "heading") return item.label && <h2 key={item.id}>{item.label}</h2>;
            if (preview) return (
              <div className={styles.profileLink} key={item.id}>
                <span>{item.label || "Título do botão"}</span><ArrowUpRight size={17} aria-hidden="true" />
              </div>
            );
            if (item.label && isPublicLink(item.url)) return (
              <a className={styles.profileLink} key={item.id} href={item.url} target="_blank" rel="noopener noreferrer">
                <span>{item.label}</span><ArrowUpRight size={17} aria-hidden="true" />
              </a>
            );
            return null;
          })}
          {preview && !page.items.length && <p className={styles.previewEmpty}>Os botões aparecem aqui.</p>}
        </div>
      </div>
    </div>
  );
}
