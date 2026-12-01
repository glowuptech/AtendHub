"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import useSWR from "swr";
import { ArrowRight, Layers2, LoaderCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

type FirstAccess = { displayName: string; email: string; pending: boolean; passwordRecovery: boolean };
const fetcher = async (url: string): Promise<FirstAccess> => {
  const response = await fetch(url, { cache: "no-store" });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? "Não foi possível validar o convite.");
  return body as FirstAccess;
};
const loginHref = "/login?next=%2Fapp%2Ftrafego-pago";

export function SetPasswordPage() {
  const { data, error, isLoading } = useSWR("/api/team/first-access", fetcher, { revalidateOnFocus: false });
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [signOutWarning, setSignOutWarning] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    if (password.length < 12 || password.length > 72) {
      setFormError("Use uma senha com pelo menos 12 e no máximo 72 caracteres.");
      return;
    }
    if (password !== confirmation) {
      setFormError("As senhas não coincidem.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/team/first-access", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível definir a senha.");
      const { error: signOutError } = await createClient().auth.signOut();
      setSignOutWarning(Boolean(signOutError));
      setCompleted(true);
    } catch (submitError) {
      setFormError(submitError instanceof Error ? submitError.message : "Não foi possível definir a senha.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="access-page">
      <section className="access-story">
        <div className="access-brand"><Layers2 size={27} /><span>Atend<span>&</span>Hub</span></div>
        <div>
          <span className="eyebrow">ACESSO DA EQUIPE</span>
          <h1>Seu espaço de trabalho começa aqui.</h1>
          <p>Defina sua senha para entrar com segurança no Atend&Hub.</p>
          <ul><li><ShieldCheck size={20} />Convite validado pelo Supabase Auth</li></ul>
        </div>
        <small>Glow Up · Veredit</small>
      </section>
      <section className="access-form-panel" aria-label="Definir senha">
        <div className="access-form-card">
          <p className="eyebrow">{data?.passwordRecovery ? "RECUPERAÇÃO DE ACESSO" : "PRIMEIRO ACESSO"}</p>
          <h2>{data?.passwordRecovery ? "Redefinir senha" : "Definir senha"}</h2>
          {isLoading ? <p role="status">Validando seu convite…</p> : null}
          {error ? <><p role="alert" className="field-error">{error.message}</p><p>O link pode ter expirado ou já ter sido usado. Solicite um novo convite ao administrador.</p><Link className="button button-outline" href="/login">Ir para o login</Link></> : null}
          {!isLoading && !error && data && !data.pending && !data.passwordRecovery ? <><p>Este link de acesso não está ativo ou já expirou. Peça ao administrador para enviar um novo e-mail de recuperação ou entre com sua senha atual.</p><Link className="button button-outline" href={loginHref}>Ir para o login <ArrowRight size={16} /></Link></> : null}
          {!isLoading && !error && data && (data.pending || data.passwordRecovery) && !completed ? <>
            <p className="muted">{data.passwordRecovery ? "Escolha uma nova senha para sua conta." : `Olá, ${data.displayName}. Crie uma senha para concluir seu primeiro acesso.`}</p>
            <form noValidate onSubmit={submit}>
              <label htmlFor="new-password">Nova senha<input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={12} maxLength={72} required /></label>
              <label htmlFor="confirm-password">Confirmar senha<input id="confirm-password" type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} minLength={12} maxLength={72} required /></label>
              <small>Use pelo menos 12 caracteres.</small>
              {formError ? <p role="alert" className="field-error">{formError}</p> : null}
              <Button type="submit" disabled={saving}>{saving ? <><LoaderCircle data-icon="inline-start" className="animate-spin" />Salvando…</> : <>{data.passwordRecovery ? "Atualizar senha" : "Salvar senha"} <ArrowRight data-icon="inline-end" /></>}</Button>
            </form>
            <p className="access-stage">{data.passwordRecovery ? `Recuperação enviada para ${data.email}` : `Convite enviado para ${data.email}`}</p>
          </> : null}
          {completed ? <><p role="status">{data?.passwordRecovery ? "Senha atualizada." : "Senha criada."} Agora entre usando seu e-mail e a nova senha.</p>{signOutWarning ? <p className="field-error">Não foi possível encerrar a sessão automaticamente. Use o botão abaixo para continuar.</p> : null}<Link className="button button-primary" href={loginHref}>Ir para o login <ArrowRight size={16} /></Link></> : null}
        </div>
      </section>
    </main>
  );
}
