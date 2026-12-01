import type { PublicItem } from "./publication";
import styles from "./diagnosis.module.css";
export function PublishedDiagnosis({ items }: { items: PublicItem[] }) {
  return (
    <div>
      {Array.from(new Set(items.map((item) => item.section))).map((section) => (
        <section key={section}>
          <h3>{section}</h3>
          <div className={styles.grid}>
            {items
              .filter((item) => item.section === section)
              .map((item, i) => (
                <article key={i} className={styles.tile}>
                  <strong>{item.question}</strong>
                  <blockquote>{item.answer}</blockquote>
                </article>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}
