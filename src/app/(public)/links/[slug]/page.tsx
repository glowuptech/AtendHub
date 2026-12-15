import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { loadPublishedLinkPage } from "@/features/client-links/server";
import { LinkPageView } from "@/features/client-links/view";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, requestHeaders] = await Promise.all([params, headers()]);
  const result = await loadPublishedLinkPage(slug, requestHeaders.get("host"));
  if (!result) notFound();
  return <main><LinkPageView page={result.page} media={result.media} /></main>;
}
