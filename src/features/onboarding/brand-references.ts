import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export const brandBucket = "client-brand-references";
export const brandImageLimit = 4 * 1024 * 1024;
export const brandReferenceLimit = 12;
export const brandFolder = (organizationId: string, clientId: string) =>
  `${organizationId}/${clientId}`;

export async function listBrandReferences(
  admin: SupabaseClient,
  organizationId: string,
  clientId: string,
  expiresIn = 3600,
) {
  const folder = brandFolder(organizationId, clientId);
  const bucket = admin.storage.from(brandBucket);
  const { data, error } = await bucket.list(folder, {
    limit: brandReferenceLimit,
    sortBy: { column: "created_at", order: "asc" },
  });
  if (error) throw error;
  if (!data.length) return [];
  const signed = await bucket.createSignedUrls(data.map(file => `${folder}/${file.name}`), expiresIn);
  if (signed.error) throw signed.error;
  return (signed.data ?? []).flatMap(file => file.path && file.signedUrl
    ? [{ id: file.path.slice(folder.length + 1), url: file.signedUrl }]
    : []);
}
