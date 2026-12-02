import { scopedPortalAccess } from "@/features/client-domains/portal-access";
import { Interview } from "@/features/onboarding/Interview";
export default async function Page() {
  const { client } = await scopedPortalAccess();
  return <Interview clientId={client.id} portal />;
}
