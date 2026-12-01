import Link from "next/link";
import type { ReactNode } from "react";
import "./legal.css";

export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="legal-page">
      <header><Link href="/login">AtendHub</Link></header>
      <main>{children}</main>
      <footer>
        <nav aria-label="Documentos do AtendHub">
          <Link href="/politica-privacidade">Política de Privacidade</Link>
          <Link href="/termos-servico">Termos de Serviço</Link>
        </nav>
      </footer>
    </div>
  );
}
