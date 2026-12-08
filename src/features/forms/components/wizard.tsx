"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { z } from "zod";
import { ArrowRight, Check } from "lucide-react";
import {
  type FormDefinition,
  type FormVersion,
  type CustomFieldDefinition,
  type FieldValue,
} from "@/domain/schemas";
import {
  normalizeFormPhone,
  phoneHint,
  validateFormAnswer,
} from "../services/phone";
import { FormPhoneInput } from "./phone-input";
import { Button } from "@/components/ui/button";
import { FieldInput } from "./field-input";
import { settingsOf } from "../services/settings";
import { questionStage } from "../services/button-events";
import { answerEvent, walkFlow } from "../services/visual-flow";
import { eligibleSteps } from "../services/routing";
import type { CaptureRepository } from "../services/capture";
type Capture = CaptureRepository["capture"];
export type WizardCapture = Pick<
  CaptureRepository,
  "progress" | "view" | "action"
> & {
  checkpoint?: (name: string, phone: string, sequence: number) => Promise<boolean>;
  navigate?: (stage: string, action?: string, eventName?: string) => void;
  capture: (
    input: Parameters<Capture>[0],
  ) => ReturnType<Capture> | Promise<ReturnType<Capture>>;
};
export function FormWizard({
  form,
  version,
  fields,
  clinicName,
  downloadUrl,
  compact = false,
  onBackgroundImageError,
  onBackgroundImageLoad,
  captureRepository,
}: {
  form: FormDefinition;
  version: FormVersion;
  fields: CustomFieldDefinition[];
  clinicName: string;
  compact?: boolean;
  onBackgroundImageError?: () => void;
  onBackgroundImageLoad?: () => void;
  captureRepository?: WizardCapture;
  downloadUrl?: string;
}) {
  const capture = captureRepository;
  const live = Boolean(capture);
  const settings = settingsOf(version.settings);
  const progress = capture?.progress(form.clientId, form.id, version.id);
  const [index, setIndex] = useState(progress?.nextIndex ?? 0),
    [answers, setAnswers] = useState<Record<string, FieldValue>>(
      progress?.answers ?? {},
    ),
    [contacts, setContacts] = useState(
      progress?.contacts ?? { name: "", phone: "", email: "" },
    ),
    [error, setError] = useState(""),
    [done, setDone] = useState(false),
    [savedPartial, setSavedPartial] = useState(Boolean(progress)),
    [introSeen, setIntroSeen] = useState(
      settings.introduction.mode !== "separate",
    );
  const session = useRef(progress?.sessionId ?? "");
  const heading = useRef<HTMLHeadingElement>(null);
  const submitted = useRef(false);
  const [sending, setSending] = useState(false);
  const hasContacts = Object.values(settings.contacts).some((c) => c.enabled);
  const routedSteps = eligibleSteps(version, fields, answers);
  const sequence = [
    ...(hasContacts && settings.contactPosition === "start"
      ? ["contacts"]
      : []),
    ...routedSteps.map((s) => s.id),
    ...(hasContacts && settings.contactPosition === "end" ? ["contacts"] : []),
  ];
  const current = sequence[index];
  const serial = useRef(0);
  const lastCheckpoint = useRef("");
  const checkpoint = capture?.checkpoint;
  const canCheckpoint = settings.contactPosition === "start" && settings.contacts.name.enabled && settings.contacts.phone.enabled;
  useEffect(() => {
    const phone = normalizeFormPhone(contacts.phone);
    const name = contacts.name.trim();
    if (!checkpoint || !canCheckpoint || current !== "contacts" || !name || !phone || done) return;
    const signature = JSON.stringify([name, phone]);
    let active = true;
    let pending = false;
    let timer: ReturnType<typeof setTimeout>;
    const send = async () => {
      if (pending || lastCheckpoint.current === signature) return;
      pending = true;
      const ok = await checkpoint(name, phone, ++serial.current).catch(() => false);
      pending = false;
      if (!active) return;
      if (ok) lastCheckpoint.current = signature;
      else timer = setTimeout(send, 5000);
    };
    const hide = () => { if (document.visibilityState === "hidden") void send(); };
    timer = setTimeout(send, 900);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", send);
    return () => {
      active = false; clearTimeout(timer);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", send);
    };
  }, [checkpoint, canCheckpoint, contacts.name, contacts.phone, current, done]);
  const step = version.steps.find((s) => s.id === current);
  const field = fields.find((f) => f.id === step?.question.fieldDefinitionId);
  const currentStepNumber = Math.min(index + 1, sequence.length);
  const progressPercent = Math.round((currentStepNumber / Math.max(sequence.length, 1)) * 100);
  const isLast = index === sequence.length - 1;
  const base = () => ({
    clientId: form.clientId,
    formId: form.id,
    versionId: version.id,
    sessionId: session.current,
  });
  useEffect(() => {
    if (!session.current) session.current = crypto.randomUUID();
    let elapsed = 0,
      last = performance.now(),
      counted = false;
    const timer = setInterval(() => {
      const now = performance.now();
      if (document.visibilityState === "visible")
        elapsed += Math.min(now - last, 500);
      last = now;
      if (
        capture &&
        !counted &&
        elapsed >= settings.tracking.viewSeconds * 1000
      ) {
        counted = true;
        try {
          capture.view({
            clientId: form.clientId,
            formId: form.id,
            versionId: version.id,
            sessionId: session.current,
          });
        } catch {
          /* Archived forms do not receive views. */
        }
      }
    }, 250);
    return () => clearInterval(timer);
    // A visit remains stable across context refreshes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.id, version.id, live, settings.tracking.viewSeconds]);
  const appearance = settings.appearance;
  const introVisible = settings.introduction.mode === "separate" && !introSeen;
  useEffect(() => {
    const target = heading.current;
    if (!introVisible && target?.closest(".public-form-page")) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    target?.focus({ preventScroll: true });
  }, [index, done, introVisible]);
  const stage = done
    ? "concluido"
    : introVisible
      ? "apresentacao"
      : step
        ? questionStage(step)
        : "contato";
  const forwardAction = `avancar-${stage}`;
  const backAction = `voltar-${stage}`;
  const formElement = useRef<HTMLFormElement>(null);
  const advanceFrom = useRef<string | null>(null);
  useEffect(() => {
    const chosenStep = advanceFrom.current;
    advanceFrom.current = null;
    if (chosenStep && chosenStep === current && !isLast) formElement.current?.requestSubmit();
  }, [answers, current, isLast]);
  const transition = useRef<{ action: string; eventName?: string } | null>(
    null,
  );
  const reportedStage = useRef<string | null>(null);
  useEffect(() => {
    if (!capture?.navigate || reportedStage.current === stage) return;
    reportedStage.current = stage;
    const click = transition.current;
    transition.current = null;
    capture.navigate(stage, click?.action, click?.eventName);
  }, [capture, stage]);

  const style = {
    "--form-primary": appearance.primary,
    "--form-button": appearance.button,
    "--form-button-text": appearance.buttonText,
    "--form-bg": appearance.background,
    "--form-panel-opacity": appearance.panelOpacity / 100,
    "--form-overlay": appearance.overlay,
    "--form-overlay-opacity": appearance.overlayOpacity / 100,
    "--form-text": appearance.text,
    "--form-border": appearance.border,
    "--choice-bg": appearance.optionBackground,
    "--choice-text": appearance.optionText,
    "--choice-selected-bg": appearance.optionSelectedBackground,
    "--choice-selected-text": appearance.optionSelectedText,
    "--form-radius": `${appearance.radius}px`,
    "--intro-align": settings.introduction.align,
    "--intro-items": {
      left: "flex-start",
      center: "center",
      right: "flex-end",
    }[settings.introduction.align],
    "--intro-vertical": {
      top: "flex-start",
      center: "center",
      bottom: "flex-end",
    }[settings.introduction.vertical],
    "--intro-width": `${settings.introduction.maxWidth}px`,
    fontFamily:
      appearance.font === "system"
        ? "ui-sans-serif, system-ui, sans-serif"
        : `"${appearance.font}", ${["Georgia", "Palatino"].includes(appearance.font) ? "serif" : "sans-serif"}`,
  } as CSSProperties;
  const validateContacts = () => {
    for (const k of ["name", "phone", "email"] as const) {
      const c = settings.contacts[k],
        v = contacts[k].trim();
      if (!c.enabled) continue;
      if (c.required && !v) throw Error(`Preencha ${c.label}`);
      if (v && k === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))
        throw Error("Informe um e-mail válido");
      if (v && k === "phone" && !normalizeFormPhone(v)) throw Error(phoneHint);
    }
  };
  const headerImage = settings.introduction.logo && (
    <img src={settings.introduction.logo} alt=""
      className={settings.introduction.headerLayout === "banner" ? "form-intro-banner" : "form-intro-logo"} />
  );
  return (
    <section
      className={`form-experience ${compact ? "compact" : ""}`}
      style={style}
    >
      {appearance.backgroundImage && (
        <img
          className="form-background-layer"
          src={appearance.backgroundImage}
          alt=""
          aria-hidden="true"
          decoding="async"
          onLoad={onBackgroundImageLoad}
          onError={onBackgroundImageError}
        />
      )}
      <div className="form-overlay-layer" aria-hidden="true" />
      <div className="form-sheet">
        {appearance.cover && (
          <img className="form-cover" src={appearance.cover} alt="" />
        )}
        {introVisible && (
          <section className="form-intro" aria-labelledby="form-intro-title">
            {headerImage}
            <h1 id="form-intro-title">
              {settings.introduction.title || form.name}
            </h1>
            <div className="form-intro-copy">
              {(settings.introduction.blocks.length
                ? settings.introduction.blocks
                : settings.description
                  ? [
                      {
                        text: settings.description,
                        style: "support" as const,
                        align: "center",
                        bold: false,
                        italic: false,
                      },
                    ]
                  : []
              ).map((block, i) => (
                <p
                  key={i}
                  style={{
                    textAlign: block.align as CSSProperties["textAlign"],
                    fontWeight: block.bold ? 700 : 400,
                    fontStyle: block.italic ? "italic" : "normal",
                  }}
                >
                  {block.text}
                </p>
              ))}
            </div>
            <Button
              type="button"
              data-action-id="iniciar"
              onClick={() => {
                transition.current = { action: "iniciar" };
                setIntroSeen(true);
              }}
            >
              {settings.introduction.buttonLabel}
              <ArrowRight size={16} />
            </Button>
          </section>
        )}
        {!introVisible && (
          <div className="form-content">
            <header>
              {settings.introduction.mode === "integrated" && index === 0 && !done && headerImage}
              <small>{clinicName}</small>
              <h1>{form.name}</h1>
              {settings.description && <p>{settings.description}</p>}
              {!live && <span className="form-preview-label">Prévia</span>}
            </header>
            {done ? (
              <div className="form-success" role="status">
                <Check size={42} />
                <h2 ref={heading} tabIndex={-1}>
                  {live ? "Cadastro concluído" : "Prévia concluída"}
                </h2>
                <p>{version.successMessage}</p>
                {version.completionDownload && (downloadUrl ? (
                  <a className="form-material-download" href={downloadUrl} download={version.completionDownload.name}>
                    {version.completionDownload.label}
                  </a>
                ) : live ? <p>Material indisponível para download no momento.</p> : (
                  <button type="button" disabled>{version.completionDownload.label}</button>
                ))}
                <progress
                  max={100}
                  value={100}
                  aria-label="Progresso do formulário"
                />
              </div>
            ) : (
              <>
                <div className="form-progress">
                  <span>
                    Etapa {currentStepNumber} de {sequence.length}
                  </span>
                  <span>
                    {progressPercent}%
                  </span>
                </div>
                <progress
                  value={currentStepNumber}
                  max={Math.max(sequence.length, 1)}
                  aria-label="Progresso do formulário"
                />
                {!sequence.length ? (
                  <p>Adicione perguntas para visualizar o formulário.</p>
                ) : (
                  <form
                    ref={formElement}
                    noValidate
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (submitted.current) return;
                      submitted.current = true;
                      setSending(true);
                      try {
                        if (current === "contacts") validateContacts();
                        else if (step && field)
                          validateFormAnswer(
                            field,
                            step.question.required,
                            answers[step.question.id],
                          );
                        else throw Error("Pergunta indisponível");
                        if (isLast) {
                          if(version.visualFlow && !walkFlow(version,fields,answers).complete)throw Error("Conecte esta saída à próxima etapa no editor do fluxo.");
                          validateContacts();
                          for (const s of routedSteps) {
                            const f = fields.find(
                              (f) => f.id === s.question.fieldDefinitionId,
                            );
                            if (!f) throw Error("Campo indisponível");
                            validateFormAnswer(
                              f,
                              s.question.required,
                              answers[s.question.id],
                            );
                          }
                        }
                        if (capture) {
                          if (isLast) {
                            await capture.capture({
                              ...base(),
                              contacts,
                              answers: Object.fromEntries(
                                routedSteps
                                  .map((s) => [
                                    s.question.id,
                                    answers[s.question.id],
                                  ])
                                  .filter(([, value]) => value !== undefined),
                              ),
                              complete: true,
                            });
                          } else if (
                            (current === "contacts" &&
                              settings.contactPosition === "start") ||
                            savedPartial
                          ) {
                            const id = await capture.capture({
                              ...base(),
                              contacts,
                              answers,
                              complete: false,
                              nextIndex: index + 1,
                            });
                            setSavedPartial(Boolean(id));
                          }
                          if (step) capture.action(base(), step.actionId);
                        }
                        setError("");
                        transition.current = {
                          action: forwardAction,
                          eventName: step ? answerEvent(version,step,field,answers[step.question.id]) : undefined,
                        };
                        if (isLast) setDone(true);
                        else setIndex((i) => i + 1);
                      } catch (err) {
                        setError(
                          err instanceof z.ZodError
                            ? err.issues[0]?.code === "invalid_type"
                              ? "Confira a resposta antes de continuar."
                              : (err.issues[0]?.message ??
                                "Confira a resposta.")
                            : err instanceof Error
                              ? err.message
                              : "Confira os campos",
                        );
                      } finally {
                        submitted.current = false;
                        setSending(false);
                      }
                    }}
                  >
                    <fieldset
                      disabled={sending}
                      style={{ display: "contents" }}
                    >
                      <h2 ref={heading} tabIndex={-1}>
                        {current === "contacts"
                          ? "Como podemos falar com você?"
                          : step?.question.label}
                      </h2>
                      {current === "contacts" ? (
                        <>
                          {(["name", "phone", "email"] as const)
                            .filter((k) => settings.contacts[k].enabled)
                            .map((k) => (
                              <label key={k}>
                                {settings.contacts[k].label}
                                {settings.contacts[k].required
                                  ? " *"
                                  : " (opcional)"}
                                {k === "phone" ? (
                                  <FormPhoneInput
                                    value={contacts.phone}
                                    aria-invalid={Boolean(error)}
                                    aria-describedby={
                                      error ? "form-error" : undefined
                                    }
                                    onChange={(phone) => {
                                      setContacts((c) => ({ ...c, phone }));
                                      setError("");
                                    }}
                                  />
                                ) : (
                                  <input
                                    type={k === "email" ? "email" : "text"}
                                    autoComplete={k}
                                    maxLength={200}
                                    value={contacts[k]}
                                    aria-invalid={Boolean(error)}
                                    onChange={(event) => {
                                      const value = event.currentTarget.value;
                                      setContacts((c) => ({
                                        ...c,
                                        [k]: value,
                                      }));
                                      setError("");
                                    }}
                                  />
                                )}
                              </label>
                            ))}
                          <p className="form-privacy">
                            {canCheckpoint && checkpoint
                              ? "Usamos o nome e o WhatsApp preenchidos aqui para atendimento, mesmo se você sair sem avançar."
                              : "Ao avançar, seus contatos e respostas serão registrados para atendimento, mesmo se você não concluir as próximas etapas."}
                          </p>
                        </>
                      ) : step && field ? (
                        <>
                          {step.description && <p>{step.description}</p>}
                          <label
                            className="sr-only"
                            htmlFor={`answer-${step.question.id}`}
                          >
                            {step.question.label}
                          </label>
                          <FieldInput
                            choiceCards
                            nationalPhone
                            id={`answer-${step.question.id}`}
                            field={{ ...field, label: step.question.label }}
                            value={answers[step.question.id]}
                            errorId={error ? "form-error" : undefined}
                            onChange={(v) => {
                              if (v != null && ["single_select", "image_choice", "boolean"].includes(field.type)) {
                                advanceFrom.current = step.id;
                              }
                              setAnswers((a) => {
                                const next = { ...a, [step.question.id]: v };
                                const eligible = new Set(
                                  eligibleSteps(version, fields, next).map(
                                    (item) => item.question.id,
                                  ),
                                );
                                for (const key of Object.keys(next))
                                  if (!eligible.has(key)) delete next[key];
                                return next;
                              });
                              setIndex((currentIndex) =>
                                Math.min(
                                  currentIndex,
                                  Math.max(sequence.length - 1, 0),
                                ),
                              );
                              setError("");
                            }}
                          />
                        </>
                      ) : null}
                      {error && (
                        <p id="form-error" role="alert" className="field-error">
                          {error}
                        </p>
                      )}
                      <div className="form-navigation">
                        <Button
                          type="button"
                          variant="ghost"
                          data-action-id={backAction}
                          disabled={index === 0}
                          onClick={() => {
                            transition.current = { action: backAction };
                            setIndex((i) => i - 1);
                            setError("");
                          }}
                        >
                          Voltar
                        </Button>
                        <Button
                          type="submit"
                          data-action-id={
                            step?.actionId ?? `contacts-${version.id}`
                          }
                          data-form-action={forwardAction}
                          data-step-id={current}
                        >
                          {isLast
                            ? "Enviar cadastro"
                            : step?.buttonLabel || "Continuar"}
                          <ArrowRight size={16} />
                        </Button>
                      </div>
                    </fieldset>
                  </form>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
