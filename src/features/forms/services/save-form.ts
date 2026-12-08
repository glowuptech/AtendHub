import { NextResponse } from "next/server";
import { z } from "zod";
import {
  FormSchema,
  type FormDefinition,
  type FormVersion,
} from "@/domain/schemas";
import { sessionOrganizationContext } from "@/lib/supabase/organization-session";
import { validateRouting } from "./routing";
import { materialBelongsTo } from "./material";
import { completionMessage } from "./completion";
import { persistedForm } from "./persisted-form";

const input = z.object({
  form: FormSchema,
  publish: z.boolean().default(false),
  expectedUpdatedAt: z.iso.datetime({ offset: true }).nullish(),
});

export async function saveForm(request: Request, existingId?: string) {
  const auth = await sessionOrganizationContext();
  if ("error" in auth) return auth.error;
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Confira o nome, o endereço e as perguntas do formulário." },
      { status: 400 },
    );
  const { form, publish, expectedUpdatedAt } = parsed.data;
  const version = form.versions.find((v) => v.id === form.activeVersionId);
  if (
    !version ||
    (existingId && form.id !== existingId) ||
    auth.organizationId !== form.organizationId
  )
    return NextResponse.json(
      { error: "Formulário ou versão inválida." },
      { status: 400 },
    );
  if (version.completionDownload && !materialBelongsTo(version.completionDownload.path, form.organizationId, form.clientId)) {
    return NextResponse.json({ error: "Anexe um PDF deste cliente." }, { status: 400 });
  }
  if (publish) {
    try {
      validateRouting(version, form.fields);
      version.successMessage = completionMessage(version.successMessage);
      if (version.settings) version.settings.enabled = true;
    } catch (error) {
      return NextResponse.json(
        {
          error: error instanceof Error ? error.message : "Revise os caminhos.",
        },
        { status: 422 },
      );
    }
  }
  const { data, error } = await writeFormVersion(
    auth.supabase,
    form,
    version,
    !existingId,
    publish,
    expectedUpdatedAt,
    auth.role,
  );
  if (error) {
    const supportId = crypto.randomUUID();
    const missingFunction = ["PGRST202","42883"].includes(error.code);
    const status = missingFunction ? 503 : error.code === "40001" || error.code === "23505" ? 409
      : error.code === "42501" ? 403 : error.code === "P0002" ? 404 : 500;
    const reason = missingFunction
      ? "O Supabase não encontrou a função de salvamento. A gestão precisa conferir as migrações e o cache da API do banco."
      : error.code === "42804" ? "O banco recusou o tipo de um campo na gravação. A gestão precisa conferir a migração de salvamento."
      : error.code === "40001"
      ? "A versão aberta ficou desatualizada ou o formulário foi arquivado. Você pode guardar suas edições em uma cópia."
      : error.code === "23505"
        ? (/slug/i.test(error.message) ? "Este endereço público já está em uso. Altere o endereço do formulário e salve novamente." : "Já existe um registro com esse endereço ou versão. Confira o endereço ou guarde suas edições em uma cópia.")
        : status === 403 ? "Sua conta não tem permissão para salvar este formulário."
        : status === 404 ? "O formulário não está disponível para esta sessão."
        : "O servidor não conseguiu gravar o formulário. Tente novamente.";
    console.error("[atendhub] form-save", { supportId, formId:form.id, code:error.code, status, publish });
    return NextResponse.json({ error: reason + (status >= 500 && error.code ? " Código do banco: " + error.code + "." : ""), code:error.code, supportId }, {status});
  }
  return NextResponse.json(persistedForm(data.form, data.versions), {
    status: existingId ? 200 : 201,
  });
}

type AuthorizedSession = Exclude<
  Awaited<ReturnType<typeof sessionOrganizationContext>>,
  { error: unknown }
>;

export async function writeFormVersion(
  supabase: AuthorizedSession["supabase"],
  form: FormDefinition,
  version: FormVersion,
  create: boolean,
  publish: boolean,
  expectedUpdatedAt?: string | null,
  role?: string,
) {
  const { id, clientId, name, slug, description, doctorId, fields } = form;
  const args = {
    p_org: form.organizationId,
    p_client: clientId,
    p_form: id,
    p_create: create,
    p_details: { name, slug, description, doctorId },
    p_version: { ...version, editedAt:new Date().toISOString() },
    p_fields: fields,
    p_publish: publish,
    p_expected_update: expectedUpdatedAt ?? null,
  };
  const result = await supabase.rpc("atendhub_save_form_version", args);
  if (result.error?.code === "42501" && role === "super_admin")
    return supabase.rpc("atendhub_admin_save_form_version", args);
  return result;
}
