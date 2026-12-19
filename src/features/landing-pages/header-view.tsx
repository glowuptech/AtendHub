"use client";

import { useId, useRef, useState, type CSSProperties } from "react";
import { Menu, X } from "lucide-react";
import type { HeaderLink, LandingHeader } from "./header-model";
import styles from "./page.module.css";

export function LandingMenu({
  header,
  links,
  cta,
  mobile,
}: {
  header: LandingHeader;
  links: { item: HeaderLink; href?: string }[];
  cta?: { item: HeaderLink; href?: string };
  mobile?: boolean;
}) {
  const id = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  function link({ item, href }: { item: HeaderLink; href?: string }) {
    const blank = href && !href.startsWith("#") && item.newTab;
    return (
      <a
        href={href}
        target={blank ? "_blank" : undefined}
        rel={blank ? "noopener noreferrer" : undefined}
        onClick={() => setOpen(false)}
      >
        {item.text}
      </a>
    );
  }
  return (
    <header
      role="banner"
      className={styles.landingHeader}
      data-sticky={header.sticky}
      data-preview-device={
        mobile === undefined ? undefined : mobile ? "phone" : "desktop"
      }
      style={
        {
          "--lp-head-bg": header.background,
          "--lp-head-ink": header.ink,
          "--lp-head-height": header.height + "px",
          "--lp-head-width": header.width + "px",
          "--lp-logo-width": header.logoWidth + "px",
          "--lp-head-cta-bg": header.ctaBackground,
          "--lp-head-cta-ink": header.ctaInk,
        } as CSSProperties
      }
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <div className={styles.landingHeaderInner}>
        <div className={styles.landingBrand}>
          {header.logo ? (
            <img
              src={header.logo}
              alt={header.name || "Logotipo"}
              fetchPriority="high"
            />
          ) : (
            header.name
          )}
        </div>
        {links.length > 0 && (
          <>
            <button
              type="button"
              className={styles.landingMenuToggle}
              ref={toggle}
              aria-controls={id}
              aria-label={open ? "Fechar menu" : "Abrir menu"}
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              {header.mobileMenu !== "text" &&
                (open ? (
                  <X size={19} aria-hidden="true" />
                ) : (
                  <Menu size={19} aria-hidden="true" />
                ))}
              {header.mobileMenu !== "icon" && <span>Menu</span>}
            </button>
            <nav
              id={id}
              aria-label="Menu principal"
              className={styles.landingNavigation}
              data-open={open}
            >
              <ul>
                {links.map((entry) => (
                  <li key={entry.item.id}>{link(entry)}</li>
                ))}
              </ul>
            </nav>
          </>
        )}
        {cta && (
          <div
            className={styles.landingHeaderCta}
            data-outline={header.ctaOutline}
          >
            {link(cta)}
          </div>
        )}
      </div>
    </header>
  );
}
