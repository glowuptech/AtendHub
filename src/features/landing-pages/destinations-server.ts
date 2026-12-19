import "server-only";
import { integrationAdmin } from "@/features/whatsapp/server";
import { slugPattern } from "@/features/client-domains/model";
import type { Destination } from "./button-targets";

export async function landingDestinations(
  organizationId: string,
  clientId: string,
): Promise<Destination[]> {
  const db = integrationAdmin();
  const scope = { organization_id: organizationId, client_id: clientId };
  const [forms, bio, pages] = await Promise.all([
    db
      .from("atendhub_forms")
      .select("id,name,slug,active_version_id")
      .match(scope)
      .eq("status", "demo")
      .not("active_version_id", "is", null)
      .order("name"),
    db
      .from("atendhub_client_link_pages")
      .select("published_slug,published")
      .match(scope)
      .not("published_slug", "is", null)
      .maybeSingle(),
    db
      .from("atendhub_client_landing_pages")
      .select("id,published_slug,published")
      .match(scope)
      .not("published_slug", "is", null)
      .order("published_slug"),
  ]);
  const err = forms.error ?? bio.error ?? pages.error;
  if (err) throw err;
  const options: Destination[] = [];
  const activeIds = (forms.data ?? []).flatMap((form) =>
    form.active_version_id ? [form.active_version_id] : [],
  );
  const snapshots = activeIds.length
    ? await db
        .from("atendhub_form_versions")
        .select("id,form_id,definition")
        .match(scope)
        .in("id", activeIds)
        .eq("state", "snapshot")
    : { data: [], error: null };
  if (snapshots.error) throw snapshots.error;
  const enabled = new Map(
    (snapshots.data ?? [])
      .filter((row) => row.definition?.version?.settings?.enabled !== false)
      .map((row) => [row.id, row.form_id]),
  );
  for (const form of forms.data ?? [])
    if (
      slugPattern.test(form.slug) &&
      enabled.get(form.active_version_id) === form.id
    )
      options.push({
        kind: "form",
        id: form.id,
        label: form.name,
        href: "/f/" + form.slug,
      });
  if (bio.data?.published_slug && slugPattern.test(bio.data.published_slug))
    options.push({
      kind: "bio",
      id: clientId,
      label: bio.data.published?.name || "Links da bio",
      href: "/links/" + bio.data.published_slug,
    });
  for (const page of pages.data ?? [])
    if (page.published_slug && slugPattern.test(page.published_slug))
      options.push({
        kind: "landing",
        id: page.id,
        label: page.published?.name || page.published_slug,
        href: "/lp/" + page.published_slug,
      });
  return options;
}
