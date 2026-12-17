import { clinicPortalContext } from "@/features/clinic-portal/context";
import { requireAtendhubMembership } from "@/lib/supabase/access";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import styles from "@/features/clinic-portal/portal.module.css";
async function logout() {
  "use server";
  await (await createClient()).auth.signOut();
  redirect("/login");
}
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await clinicPortalContext();
  if (!ctx) await requireAtendhubMembership();
  return (
    <main className={styles.portal}>
      <header>
        <h1>{ctx?.client.name ?? "Portal do cliente"}</h1>
        <nav aria-label="Portal da clínica">
          {ctx && <a href="/portal">Visão geral</a>}
          {ctx && <a href="/portal/agendamentos">Agenda</a>}
          {ctx && !ctx.external && (
            <>
              <a href="/portal/aprovacoes">Aprovações</a>
              <a href="/portal/trafego-pago">Tráfego pago</a>
            </>
          )}
          <form action={logout}>
            <button>Sair</button>
          </form>
        </nav>
      </header>
      {children}
    </main>
  );
}
