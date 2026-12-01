import { notFound } from "next/navigation";
import { brandedPortalContext } from "@/features/client-domains/portal";
import { PublishedDiagnosis } from "@/features/onboarding/PublishedDiagnosis";
import type { Publication } from "@/features/onboarding/publication";

export default async function Page() {
  const context = await brandedPortalContext();
  if (!context) notFound();
  const { data, error } = await context.supabase
    .from("atendhub_diagnosis_publications")
    .select("revision,items,published_at")
    .eq("client_id", context.client.id)
    .maybeSingle<Publication>();
  if (error) throw new Error("Não foi possível carregar o diagnóstico.");
  return (
    <section>
      <h2>Diagnóstico da clínica</h2>
      {data?.items.length ? (
        <>
          <p>
            Versão {data.revision} · Publicada em{" "}
            {new Date(data.published_at).toLocaleDateString("pt-BR", {
              timeZone: "America/Sao_Paulo",
            })}
          </p>
          <PublishedDiagnosis items={data.items} />
        </>
      ) : (
        <p>A agência ainda não disponibilizou um diagnóstico.</p>
      )}
    </section>
  );
}
