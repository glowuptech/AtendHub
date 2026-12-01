import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdminClient = ReturnType<typeof createAdminClient<any>>;
const passwordSchema = z.object({ password: z.string().min(12).max(72) });

async function getContext() {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: NextResponse.json({ error: "O convite é inválido ou expirou. Solicite um novo convite ao administrador." }, { status: 401 }) } as const;
  }

  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceRole || !supabaseUrl) {
    return { error: NextResponse.json({ error: "Não foi possível validar o convite." }, { status: 500 }) } as const;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const admin = createAdminClient<any>(supabaseUrl, serviceRole, { auth: { autoRefreshToken: false, persistSession: false } }) as AdminClient;
  const { data: member, error: memberError } = await admin
    .from("atendhub_team_members")
    .select("id, organization_id, display_name, status, first_access_completed_at")
    .eq("id", user.id)
    .maybeSingle();
  if (memberError) {
    return { error: NextResponse.json({ error: "Não foi possível validar o convite." }, { status: 500 }) } as const;
  }
  if (!member || member.status !== "active") {
    return { error: NextResponse.json({ error: "Este convite não está disponível para este usuário." }, { status: 403 }) } as const;
  }

  return { admin, user, member } as const;
}

export async function GET() {
  const context = await getContext();
  if ("error" in context) return context.error;
  return NextResponse.json({
    displayName: context.member.display_name,
    email: context.user.email ?? "",
    pending: context.member.first_access_completed_at === null,
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const context = await getContext();
  if ("error" in context) return context.error;

  const parsed = passwordSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "A senha deve ter entre 12 e 72 caracteres." }, { status: 400 });
  }
  if (context.member.first_access_completed_at !== null) {
    return NextResponse.json({ error: "Este primeiro acesso já foi concluído. Entre pela página de login." }, { status: 409 });
  }

  const { error: passwordError } = await context.admin.auth.admin.updateUserById(context.user.id, {
    password: parsed.data.password,
  });
  if (passwordError) {
    return NextResponse.json({ error: "Não foi possível definir a senha. Confira os requisitos e tente novamente." }, { status: 400 });
  }

  const { data: completed, error: completionError } = await context.admin
    .from("atendhub_team_members")
    .update({ first_access_completed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", context.user.id)
    .eq("organization_id", context.member.organization_id)
    .eq("status", "active")
    .is("first_access_completed_at", null)
    .select("id")
    .maybeSingle();
  if (completionError || !completed) {
    return NextResponse.json({ error: "A senha foi atualizada, mas não foi possível concluir o primeiro acesso. Tente novamente." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
