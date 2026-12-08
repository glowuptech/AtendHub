import { z } from "zod";
import { clientScope, MediaError } from "@/features/paid-media/server";
import { integrationAdmin } from "@/features/whatsapp/server";
import { sessionOrganizationContext } from "@/lib/supabase/organization-session";
import { formMaterialBucket, formMaterialLimit } from "@/features/forms/services/material";

export async function POST(request: Request) {
  const auth = await sessionOrganizationContext();
  if ("error" in auth) return auth.error;
  const length = Number(request.headers.get("content-length"));
  if (length > formMaterialLimit + 65536) return Response.json({ error: "O PDF deve ter até 4 MB." }, { status: 413 });

  const body = await request.formData().catch(() => null);
  const client = z.uuid().safeParse(body?.get("clientId"));
  const file = body?.get("file");
  if (!client.success || !(file instanceof File) || file.size > formMaterialLimit ||
      !file.name.toLowerCase().endsWith(".pdf") || await file.slice(0, 5).text() !== "%PDF-") {
    return Response.json({ error: "Selecione um PDF válido de até 4 MB." }, { status: 400 });
  }
  try {
    await clientScope(auth, client.data);
    const path = `${auth.organizationId}/${client.data}/${crypto.randomUUID()}.pdf`;
    const { error } = await integrationAdmin().storage.from(formMaterialBucket).upload(path, file, {
      contentType: "application/pdf",
    });
    if (error) throw error;
    const name = file.name.replace(/[\r\n/\\]/g, "").slice(-150);
    return Response.json({ path, name }, { status: 201 });
  } catch (error) {
    return Response.json({ error: "Não foi possível anexar o PDF." }, { status: error instanceof MediaError ? error.status : 500 });
  }
}
