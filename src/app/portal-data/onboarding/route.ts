import { scopedPortalAccess } from "@/features/client-domains/portal-access";
import {
  readSections,
  saveSection,
  contributions,
} from "@/features/onboarding/section-server";
export async function GET() {
  const { admin, client } = await scopedPortalAccess();
  return readSections(admin, client.id, contributions);
}
export async function PUT(request: Request) {
  const { admin, client } = await scopedPortalAccess();
  return saveSection(request, admin, client.id, contributions);
}
