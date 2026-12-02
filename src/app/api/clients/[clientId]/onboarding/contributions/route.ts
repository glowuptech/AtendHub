import { access, type Context } from "@/features/onboarding/access";
import {
  readSections,
  contributions,
} from "@/features/onboarding/section-server";
export async function GET(_: Request, context: Context) {
  const a = await access(context);
  if (a.denied) return a.denied;
  return readSections(a.db, a.clientId, contributions);
}
