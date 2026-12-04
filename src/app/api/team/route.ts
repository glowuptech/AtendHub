import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

// This project does not yet generate Supabase Database types; the route still validates every payload with Zod.
// Supabase Database types will be generated once the shared project schema is published.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdminClient = ReturnType<typeof createAdminClient<any>>;
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createPasswordRecoveryTicket } from "@/lib/auth/password-recovery-ticket";

const roleSchema = z.enum(["attendant", "manager", "super_admin"]);
const accessModeSchema = z.enum(["all", "selected"]);
const permissionSchema = z.object({ key: z.string().regex(/^[a-z_]+\.[a-z_]+$/), grant: z.enum(["none", "own", "team", "all"]) });
const accessSchema = z.object({ clientId: z.string().uuid(), enabled: z.boolean() });
const resendInviteSchema = z.object({ action: z.literal("resend-invite"), memberId: z.string().uuid() });
const recoveryEmailSchema = z.object({ action: z.literal("send-password-recovery"), memberId: z.string().uuid() });
const INVITE_REDIRECT_URL = "https://painel.atendehub.app/auth/callback?next=%2Fdefinir-senha";
const PASSWORD_RECOVERY_REDIRECT_URL = "https://painel.atendehub.app/auth/callback";
const memberSchema = z.object({
  displayName: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(320).optional().or(z.literal("")),
  role: roleSchema,
  status: z.enum(["active", "inactive"]),
  clientAccessMode: accessModeSchema,
  permissions: z.array(permissionSchema).max(100),
  clientAccess: z.array(accessSchema).max(1000),
});

async function context() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Não autorizado." }, { status: 401 }) } as const;
  const { data: membership, error } = await supabase.from("atendhub_team_members").select("id, organization_id, role, status").eq("id", user.id).eq("status", "active").maybeSingle();
  if (error || !membership || membership.role !== "super_admin") return { error: NextResponse.json({ error: "Acesso negado." }, { status: 403 }) } as const;
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceRole || !supabaseUrl) return { error: NextResponse.json({ error: "Configuração segura incompleta." }, { status: 500 }) } as const;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const admin = createAdminClient<any>(supabaseUrl, serviceRole, { auth: { autoRefreshToken: false, persistSession: false } });
  return { admin: admin as AdminClient, organizationId: membership.organization_id, userId: user.id } as const;
}

function responseError(error: unknown, status = 400) {
  return NextResponse.json({ error: error instanceof Error ? error.message : typeof error === "string" ? error : "Não foi possível salvar a equipe." }, { status });
}

export async function GET() {
  const auth = await context();
  if ("error" in auth) return auth.error;
  const [{ data: members, error }, { data: clients, error: clientsError }, { data: users, error: usersError }] = await Promise.all([
    auth.admin.from("atendhub_team_members").select("id, organization_id, display_name, role, status, client_access_mode, first_access_completed_at, atendhub_team_client_access(client_id), atendhub_team_member_permissions(permission_key, grant_level)").eq("organization_id", auth.organizationId).order("display_name"),
    auth.admin.from("atendhub_clients").select("id, name, status").eq("organization_id", auth.organizationId).order("name"),
    auth.admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);
  if (error || clientsError || usersError) return responseError(error ?? clientsError ?? usersError, 500);
  const emails = new Map((users?.users ?? []).map((user) => [user.id, user.email ?? ""]));
  return NextResponse.json({
    members: (members ?? []).map((member) => ({ ...member, email: emails.get(member.id) ?? "" })),
    clients: clients ?? [],
  });
}

function escapeHtml(value: string) {
  return value.replace(/[&<>\"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}

async function sendResendEmail(input: { email: string; displayName: string; actionLink: string; purpose: "invite" | "password-recovery" }) {
  const apiKey = process.env.RESEND_API_KEY;
  const configuredSender = process.env.RESEND_EMAIL_DOMAIN?.trim();
  const senderAddress = configuredSender?.includes("@") ? configuredSender : `convites@${configuredSender ?? ""}`;
  if (!apiKey || !configuredSender || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(senderAddress)) {
    return new Error("O envio de e-mail não está configurado.");
  }

  const name = escapeHtml(input.displayName);
  const link = escapeHtml(input.actionLink);
  const isRecovery = input.purpose === "password-recovery";
  const subject = isRecovery ? "Redefina sua senha do AtendHub" : "Seu convite para o AtendHub";
  const title = isRecovery ? "Redefinição de senha" : "Seu acesso ao AtendHub";
  const message = isRecovery
    ? "Recebemos uma solicitação para redefinir a senha da sua conta. Use o botão abaixo para escolher uma nova senha. Este link expira em 15 minutos."
    : "Você recebeu um convite para acessar a equipe do AtendHub. Para concluir seu primeiro acesso, defina sua senha:";
  const button = isRecovery ? "Redefinir minha senha" : "Definir minha senha";
  const text = isRecovery
    ? `Olá, ${input.displayName}. Redefina sua senha do AtendHub neste link (válido por 15 minutos): ${input.actionLink}. Se você não solicitou esta alteração, ignore esta mensagem.`
    : `Olá, ${input.displayName}. Você recebeu um convite para acessar a equipe do AtendHub. Defina sua senha neste link: ${input.actionLink}. Se você não esperava este convite, ignore esta mensagem.`;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: `AtendHub <${senderAddress}>`,
      to: [input.email],
      subject,
      html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#20252b"><h1>${title}</h1><p>Olá, ${name}.</p><p>${message}</p><p><a href="${link}" style="display:inline-block;padding:12px 18px;background:#1f5668;color:#fff;text-decoration:none;border-radius:6px">${button}</a></p><p>Se você não solicitou esta alteração, ignore esta mensagem.</p><p>AtendHub</p></div>`,
      text,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) return new Error("Não foi possível entregar o e-mail. Tente novamente em instantes.");
  return null;
}

async function resendInvite(auth: Exclude<Awaited<ReturnType<typeof context>>, { error: unknown }>, memberId: string) {
  const { data: member, error: memberError } = await auth.admin
    .from("atendhub_team_members")
    .select("id, display_name, status, first_access_completed_at, invite_last_sent_at")
    .eq("id", memberId)
    .eq("organization_id", auth.organizationId)
    .maybeSingle();
  if (memberError) return responseError(memberError, 500);
  if (!member) return responseError("Funcionário não encontrado.", 404);
  if (member.status !== "active") return responseError("Ative o funcionário antes de reenviar o convite.", 409);
  if (member.first_access_completed_at !== null) return responseError("Este funcionário já concluiu o primeiro acesso.", 409);

  const now = new Date();
  if (member.invite_last_sent_at && now.getTime() - new Date(member.invite_last_sent_at).getTime() < 60000) {
    return NextResponse.json({ error: "Aguarde um minuto antes de reenviar este convite." }, { status: 429 });
  }

  const { data: authUser, error: authUserError } = await auth.admin.auth.admin.getUserById(memberId);
  if (authUserError || !authUser.user?.email) return responseError(authUserError ?? new Error("Este usuário não possui um e-mail válido."), 400);
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) return responseError("Configuração segura incompleta.", 500);

  let claimQuery = auth.admin.from("atendhub_team_members")
    .update({ invite_last_sent_at: now.toISOString() })
    .eq("id", memberId)
    .eq("organization_id", auth.organizationId)
    .is("first_access_completed_at", null);
  claimQuery = member.invite_last_sent_at
    ? claimQuery.eq("invite_last_sent_at", member.invite_last_sent_at)
    : claimQuery.is("invite_last_sent_at", null);
  const { data: claimed, error: claimError } = await claimQuery.select("id").maybeSingle();
  if (claimError) return responseError(claimError, 500);
  if (!claimed) return NextResponse.json({ error: "O convite foi atualizado por outra solicitação. Aguarde e tente novamente." }, { status: 429 });

  const expectedOrigin = new URL(supabaseUrl).origin;
  const { data: generated, error: linkError } = await auth.admin.auth.admin.generateLink({
    type: "invite",
    email: authUser.user.email,
    options: { redirectTo: INVITE_REDIRECT_URL },
  });
  if (linkError || !generated.properties.action_link) return responseError(linkError ?? new Error("Não foi possível gerar um novo convite."), 400);

  let actionLink: string;
  try {
    const parsedLink = new URL(generated.properties.action_link);
    if (parsedLink.protocol !== "https:" || parsedLink.origin !== expectedOrigin) throw new Error("Invalid invitation link origin");
    actionLink = parsedLink.toString();
  } catch {
    return responseError(new Error("Não foi possível validar o link do convite."), 500);
  }

  try {
    const emailError = await sendResendEmail({ email: authUser.user.email, displayName: member.display_name, actionLink, purpose: "invite" });
    if (emailError) return responseError(emailError, 502);
  } catch {
    return responseError(new Error("Não foi possível enviar o convite. Tente novamente em instantes."), 502);
  }
  return NextResponse.json({ ok: true });
}

async function sendPasswordRecovery(auth: Exclude<Awaited<ReturnType<typeof context>>, { error: unknown }>, memberId: string) {
  const { data: member, error: memberError } = await auth.admin
    .from("atendhub_team_members")
    .select("id, display_name, status, first_access_completed_at, invite_last_sent_at")
    .eq("id", memberId)
    .eq("organization_id", auth.organizationId)
    .maybeSingle();
  if (memberError) return responseError(memberError, 500);
  if (!member) return responseError("Funcionário não encontrado.", 404);
  if (member.status !== "active") return responseError("Ative o funcionário antes de enviar a recuperação.", 409);
  if (member.first_access_completed_at === null) return responseError("Este funcionário ainda não concluiu o primeiro acesso. Reenvie o convite.", 409);

  const now = new Date();
  if (member.invite_last_sent_at && now.getTime() - new Date(member.invite_last_sent_at).getTime() < 60000) {
    return NextResponse.json({ error: "Aguarde um minuto antes de enviar outro e-mail de acesso." }, { status: 429 });
  }

  const { data: authUser, error: authUserError } = await auth.admin.auth.admin.getUserById(memberId);
  if (authUserError || !authUser.user?.email) return responseError(authUserError ?? new Error("Este usuário não possui um e-mail válido."), 400);
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) return responseError("Configuração segura incompleta.", 500);

  let claimQuery = auth.admin.from("atendhub_team_members")
    .update({ invite_last_sent_at: now.toISOString() })
    .eq("id", memberId)
    .eq("organization_id", auth.organizationId)
    .eq("status", "active")
    .not("first_access_completed_at", "is", null);
  claimQuery = member.invite_last_sent_at
    ? claimQuery.eq("invite_last_sent_at", member.invite_last_sent_at)
    : claimQuery.is("invite_last_sent_at", null);
  const { data: claimed, error: claimError } = await claimQuery.select("id").maybeSingle();
  if (claimError) return responseError(claimError, 500);
  if (!claimed) return NextResponse.json({ error: "Outro e-mail de acesso foi enviado agora. Aguarde um minuto e tente novamente." }, { status: 429 });

  const ticket = createPasswordRecoveryTicket(memberId);
  const next = `/definir-senha?modo=recuperacao&ticket=${encodeURIComponent(ticket)}`;
  const redirect = new URL(PASSWORD_RECOVERY_REDIRECT_URL);
  redirect.searchParams.set("next", next);
  const { data: generated, error: linkError } = await auth.admin.auth.admin.generateLink({
    type: "recovery",
    email: authUser.user.email,
    options: { redirectTo: redirect.toString() },
  });
  if (linkError || !generated.properties.action_link) return responseError(linkError ?? new Error("Não foi possível gerar o link de recuperação."), 400);

  let actionLink: string;
  try {
    const parsedLink = new URL(generated.properties.action_link);
    if (parsedLink.protocol !== "https:" || parsedLink.origin !== new URL(supabaseUrl).origin) throw new Error("Invalid recovery link origin");
    actionLink = parsedLink.toString();
  } catch {
    return responseError(new Error("Não foi possível validar o link de recuperação."), 500);
  }

  try {
    const emailError = await sendResendEmail({ email: authUser.user.email, displayName: member.display_name, actionLink, purpose: "password-recovery" });
    if (emailError) return responseError(emailError, 502);
  } catch {
    return responseError(new Error("Não foi possível enviar o e-mail de recuperação. Tente novamente em instantes."), 502);
  }
  return NextResponse.json({ ok: true });
}

export async function POST(request: Request) {
  const auth = await context();
  if ("error" in auth) return auth.error;
  const payload = await request.json().catch(() => null);
  const resend = resendInviteSchema.safeParse(payload);
  if (resend.success) return resendInvite(auth, resend.data.memberId);
  const recovery = recoveryEmailSchema.safeParse(payload);
  if (recovery.success) return sendPasswordRecovery(auth, recovery.data.memberId);

  const parsed = memberSchema.safeParse(payload);
  if (!parsed.success) return responseError(parsed.error.issues[0]?.message);
  const input = parsed.data;
  const email = input.email;
  if (!email) return responseError("Informe um e-mail para enviar o convite.");
  const { data: existing } = await auth.admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (existing.users.some((item) => item.email?.toLowerCase() === email.toLowerCase())) return NextResponse.json({ error: "Este e-mail já existe no Auth compartilhado. Confirme a conta explicitamente antes de vinculá-la." }, { status: 409 });
  const { data: invited, error: inviteError } = await auth.admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: INVITE_REDIRECT_URL,
    data: { display_name: input.displayName },
  });
  if (inviteError || !invited.user) return responseError(inviteError ?? new Error("Não foi possível enviar o convite."));
  const { error: memberError } = await auth.admin.from("atendhub_team_members").insert({ id: invited.user.id, organization_id: auth.organizationId, display_name: input.displayName, role: input.role, status: input.status, client_access_mode: input.clientAccessMode, first_access_completed_at: null, invite_last_sent_at: null });
  if (memberError) { await auth.admin.auth.admin.deleteUser(invited.user.id); return responseError(memberError); }
  await persistAccess(auth.admin, auth.organizationId, invited.user.id, input);
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await context();
  if ("error" in auth) return auth.error;
  const memberId = new URL(request.url).searchParams.get("memberId");
  if (!memberId || !z.string().uuid().safeParse(memberId).success) return responseError("Funcionário inválido.");
  if (memberId === auth.userId) return responseError("Você não pode alterar o próprio cargo ou status.", 403);
  const parsed = memberSchema.safeParse(await request.json());
  if (!parsed.success) return responseError(parsed.error.issues[0]?.message);
  const input = parsed.data;
  const { error: memberError } = await auth.admin.from("atendhub_team_members").update({ display_name: input.displayName, role: input.role, status: input.status, client_access_mode: input.clientAccessMode, updated_at: new Date().toISOString() }).eq("id", memberId).eq("organization_id", auth.organizationId);
  if (memberError) return responseError(memberError);
  await persistAccess(auth.admin, auth.organizationId, memberId, input);
  return NextResponse.json({ ok: true });
}

async function persistAccess(admin: AdminClient, organizationId: string, memberId: string, input: z.infer<typeof memberSchema>) {
  await admin.from("atendhub_team_client_access").delete().eq("team_member_id", memberId).eq("organization_id", organizationId);
  const selected = input.clientAccessMode === "selected" ? input.clientAccess.filter((item) => item.enabled).map((item) => ({ team_member_id: memberId, organization_id: organizationId, client_id: item.clientId })) : [];
  if (selected.length) await admin.from("atendhub_team_client_access").insert(selected);
  await admin.from("atendhub_team_member_permissions").delete().eq("team_member_id", memberId).eq("organization_id", organizationId);
  const permissions = input.permissions.filter((item) => item.grant !== "none").map((item) => ({ team_member_id: memberId, organization_id: organizationId, permission_key: item.key, grant_level: item.grant }));
  if (permissions.length) await admin.from("atendhub_team_member_permissions").insert(permissions);
}
