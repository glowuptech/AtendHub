import { cache } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { integrationAdmin } from "@/features/whatsapp/server";
import { tenantSlug, slugPattern } from "@/features/client-domains/model";
import { tenantAtHost } from "@/features/client-domains/server";
import { allSections, schema } from "@/features/landing-pages/model";
import { LandingView } from "@/features/landing-pages/view";
import { LandingPixel } from "@/features/landing-pages/pixel";

import { landingDestinations } from "@/features/landing-pages/destinations-server";

const load = cache(async (slug: string) => {
  if (!slugPattern.test(slug)) notFound();
  const host = (await headers()).get("host");
  const q = integrationAdmin()
    .from("atendhub_client_landing_pages")
    .select("published,organization_id,client_id")
    .eq("published_slug", slug);
  if (tenantSlug(host)) {
    const client = await tenantAtHost(host);
    if (!client) notFound();
    q.eq("client_id", client);
  }
  const { data, error } = await q.maybeSingle();
  if (error) throw new Error("Falha ao consultar a página.");
  const parsed = schema.safeParse(data?.published);
  if (!parsed.success) notFound();
  return {
    page: parsed.data,
    organizationId: data!.organization_id,
    clientId: data!.client_id,
  };
});
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  const { page: p } = await load((await params).slug);
  return {
    title: p.name,
    description: p.description,
    robots: { index: p.indexable, follow: p.indexable },
  };
}
export default async function Page({ params }: Props) {
  const { page: p, organizationId, clientId } = await load((await params).slug);
  const linked = allSections(p).some((s) =>
    s.columns
      .flat()
      .some(
        (b) =>
          b.type === "button" &&
          b.buttonTarget &&
          b.buttonTarget.kind !== "anchor",
      ),
  );
  const destinations = linked
    ? await landingDestinations(organizationId, clientId).catch(() => [])
    : [];

  return (
    <main>
      <LandingView page={p} destinations={destinations} />
      {p.pixel && <LandingPixel id={p.pixel} slug={p.slug} />}
    </main>
  );
}
