import { access, table, type Context } from "@/features/onboarding/access";
import {
  readSections,
  saveSection,
} from "@/features/onboarding/section-server";
export async function GET(_: Request, context: Context) {
  const a = await access(context);
  return a.denied ?? readSections(a.db!, a.clientId!, table);
}
export async function PUT(request: Request, context: Context) {
  const a = await access(context);
  return a.denied ?? saveSection(request, a.db!, a.clientId!, table);
}
