import "server-only";
import { integrationAdmin } from "@/features/whatsapp/server";
import { tenantSlug, slugPattern } from "@/features/client-domains/model";
import { tenantAtHost } from "@/features/client-domains/server";
import { linkPageSchema, type LinkPage, type LinkPageMedia } from "./model";

export const linkPageBucket = "client-link-pages";
export const linkPageTable = "atendhub_client_link_pages";

export async function signLinkPageMedia(
  admin: ReturnType<typeof integrationAdmin>, scope: string, page: LinkPage,
): Promise<LinkPageMedia> {
  const media: LinkPageMedia = {};
  await Promise.all((["avatar", "backgroundImage"] as const).map(async field => {
    if (!page[field]) return;
    const { data } = await admin.storage.from(linkPageBucket).createSignedUrl(scope + page[field], 3600);
    if (data) media[field] = data.signedUrl;
  }));
  return media;
}

export async function loadPublishedLinkPage(slug: string, host: string | null) {
  if (!slugPattern.test(slug)) return null;
  const admin = integrationAdmin();
  const domainClient = tenantSlug(host) ? await tenantAtHost(host) : null;
  if (tenantSlug(host) && !domainClient) return null;
  const query = admin.from(linkPageTable).select("published,organization_id,client_id").eq("published_slug", slug);
  if (domainClient) query.eq("client_id", domainClient);
  const { data, error } = await query.maybeSingle();
  if (error || !data) return null;
  const page = linkPageSchema.safeParse(data.published);
  if (!page.success) return null;
  const media = await signLinkPageMedia(admin, `${data.organization_id}/${data.client_id}/`, page.data);
  return { page: page.data, media };
}
