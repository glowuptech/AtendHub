import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { integrationAdmin } from "@/features/whatsapp/server";
import { tenantAtHost } from "@/features/client-domains/server";
import { tenantSlug, rootDomain } from "@/features/client-domains/model";
import { createClient } from "@/lib/supabase/server";

async function sendLink(form: FormData) {
  "use server";
  const email = z
    .string()
    .trim()
    .toLowerCase()
    .email()
    .parse(form.get("email"));
  const host = (await headers()).get("host"),
    slug = tenantSlug(host);
  const client = slug && (await tenantAtHost(host));
  if (!client) redirect("/acesso-negado");
  const grant = await integrationAdmin()
    .from("atendhub_portal_access")
    .select("client_id")
    .eq("client_id", client)
    .eq("email", email)
    .maybeSingle();
  if (grant.error) redirect("/login?portal=erro");
  if (grant.data) {
    const auth = await createClient();
    const result = await auth.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo:
          "https://" + slug + "." + rootDomain + "/auth/callback?next=/portal",
      },
    });
    if (result.error) redirect("/login?portal=erro");
  }
  redirect("/login?portal=enviado");
}
export function ClinicLogin({ status }: { status?: string }) {
  return (
    <main className="access-page">
      <section className="access-form-panel">
        <div className="access-form-card">
          <p className="eyebrow">Atend&amp;Hub · Portal da clínica</p>
          <h1>Entre no seu portal</h1>
          <form action={sendLink}>
            <label>
              E-mail autorizado
              <input type="email" name="email" autoComplete="email" required />
            </label>
            <button type="submit">Receber link de acesso</button>
          </form>
          {status === "enviado" && (
            <p role="status">
              Se seu e-mail estiver autorizado, você receberá um link. Abra-o
              neste navegador.
            </p>
          )}
          {status === "erro" && (
            <p role="alert">
              Não foi possível enviar o link. Tente novamente em instantes.
            </p>
          )}
          <a href="/login?equipe=1&next=/portal">Entrar com conta da equipe</a>
        </div>
      </section>
    </main>
  );
}
