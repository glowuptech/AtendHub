import { headers } from "next/headers";
import { AccessPage } from "@/features/auth/access-page";
import { ClinicLogin } from "@/features/clinic-portal/login";
import { tenantSlug } from "@/features/client-domains/model";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ portal?: string; equipe?: string }>;
}) {
  const query = await searchParams;
  if (tenantSlug((await headers()).get("host")) && query.equipe !== "1")
    return <ClinicLogin status={query.portal} />;
  return <AccessPage />;
}
