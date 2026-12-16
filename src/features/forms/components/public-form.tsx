"use client";
import { useEffect, useRef, useState } from "react";
import { Id, type FormDefinition } from "@/domain/schemas";
import {
  standardButtonEvents,
  updateStageUrl,
} from "../services/button-events";
import { settingsOf } from "../services/settings";
import { initializeFormPixel, trackFormPixel } from "../services/meta-pixel";
import { FormWizard, type WizardCapture } from "./wizard";

export function PublicForm({
  form,
}: {
  form: FormDefinition & { clinicName: string };
}) {
  const attempt = useRef<{ key: string; started: number; sequence: number } | null>(null);
  const conversionKey = useRef<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string>();
  const version = form.versions[0];
  const { tracking } = settingsOf(version.settings);
  const storageKey = `atendhub:form-attempt:${form.id}:${version.id}`;
  function getAttempt() {
    if (attempt.current) return attempt.current;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
      if (Id.safeParse(saved?.key).success && Number.isFinite(saved?.started)
        && Date.now() - saved.started < 24 * 60 * 60 * 1000
        && Number.isInteger(saved?.sequence) && saved.sequence >= 0 && saved.sequence < 2147483647) {
        attempt.current = { key: saved.key, started: saved.started, sequence: saved.sequence };
        return attempt.current;
      }
    } catch {
      // Storage can be disabled by the browser.
    }
    attempt.current = { key: crypto.randomUUID(), started: Date.now(), sequence: 0 };
    saveAttempt(attempt.current);
    return attempt.current;
  }
  function saveAttempt(value: { key: string; started: number; sequence: number }) {
    try { sessionStorage.setItem(storageKey, JSON.stringify(value)); } catch { /* Keep the in-memory attempt. */ }
  }
  function clearAttempt(key: string) {
    try {
      if (JSON.parse(sessionStorage.getItem(storageKey) ?? "null")?.key === key) sessionStorage.removeItem(storageKey);
    } catch { /* Nothing to clear. */ }
  }
  const viewedSession = useRef("");
  const trackedActions = useRef(new Set<string>());
  const click = useRef<string | undefined>(undefined);
  const pixelEnabled=()=> !(navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl;
  useEffect(() => {
    if(!pixelEnabled()) return;
    const fbclid=new URLSearchParams(window.location.search).get("fbclid");
    if(tracking.pixelId && fbclid && /^[\w-]{1,500}$/.test(fbclid) && !click.current) click.current="fb.1."+Date.now()+"."+fbclid;
    initializeFormPixel(tracking.pixelId);
  }, [tracking.pixelId]);
  const endpoint = `/api/public/forms/${encodeURIComponent(form.slug)}`;
  const sendEvent = (
    eventType: "view" | "action",
    sessionId: string,
    actionId?: string,
    eventId?: string,
  ) => {
    void fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ click:click.current,eventType, actionId, sessionId, eventId, versionId: version.id }),
      keepalive: true,
    });
  };
  const capture: WizardCapture = {
    progress: () => null,
    checkpoint: async (name, phone) => {
      const current = getAttempt();
      current.sequence += 1;
      saveAttempt(current);
      const response = await fetch(endpoint, {method: "POST", keepalive: true,
        headers: {"Content-Type":"application/json"}, body: JSON.stringify({
          eventType: "contactCheckpoint", idempotencyKey: current.key,
          versionId: version.id, name, phone, sequence: current.sequence,
        })});
      return response.ok;
    },
    view: (input) => {
      if (viewedSession.current === input.sessionId) return;
      viewedSession.current=input.sessionId;
      const eventId = input.sessionId;
      sendEvent("view", input.sessionId, undefined, eventId);
      if (pixelEnabled() && tracking.pageView) trackFormPixel(tracking.pixelId, "PageView", false, eventId);
    },
    action: (input, actionId) => sendEvent("action", input.sessionId, actionId),
    navigate: (stage, action, stepEvent) => {
      updateStageUrl(stage, action);
      if (!action || !pixelEnabled()) return;
      if (tracking.trackStageUrls)
        trackFormPixel(tracking.pixelId, "EtapaFormulario", true);
      if (stage === "concluido" && tracking.lead && conversionKey.current)
        trackFormPixel(tracking.pixelId, "Lead", false, conversionKey.current);
      const name = stepEvent || tracking.buttonEvents?.[action];
      if (
        !name ||
        ["Lead", "PageView"].includes(name) ||
        trackedActions.current.has(JSON.stringify([action,name]))
      )
        return;
      trackedActions.current.add(JSON.stringify([action,name]));
      if (tracking.trackStageUrls && name === "EtapaFormulario") return;
      const eventId = crypto.randomUUID();
      if (tracking.pixelId) {
        void fetch(endpoint, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ click:click.current,eventType: "buttonConversion", versionId: version.id, action, eventId, eventName:name }),
          keepalive: true,
        }).catch(() => {});
      }
      trackFormPixel(
        tracking.pixelId,
        name,
        !standardButtonEvents.includes(name),
        eventId,
      );
    },
    capture: async (input) => {
      const current = getAttempt();
      const query = new URLSearchParams(window.location.search);
      const campaign = query.get("meta_campaign_id");
      const ad = query.get("meta_ad_id");
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...input, click:click.current,
          idempotencyKey: current.key,
          ...(campaign && { campaign, ad }),
        }),
      });
      const result = await response.json().catch(() => null);
      if (
        !response.ok ||
        result?.ok !== true ||
        result.complete !== input.complete ||
        !Id.safeParse(result.leadId).success
      ) {
        throw new Error(
          result?.error ??
            "Não foi possível confirmar o cadastro. Tente novamente.",
        );
      }
      if (input.complete) {
        conversionKey.current = result.conversionKey === undefined ? current.key
          : Id.safeParse(result.conversionKey).success ? result.conversionKey : null;
        clearAttempt(current.key);
        if (typeof result.downloadUrl === "string") setDownloadUrl(result.downloadUrl);
      }
      return result.leadId;
    },
  };
  const page = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = page.current;
    const viewport = window.visualViewport;
    const mobile = window.matchMedia("(max-width: 600px)");
    if (!root || !viewport) return;

    let frame = 0;
    function syncViewport() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!root || !viewport || !mobile.matches || viewport.scale !== 1) return;
        const field = document.activeElement;
        const editing = field instanceof HTMLElement && root.contains(field)
          && field.matches("input:not([type=radio]):not([type=checkbox]), textarea, select");
        const keyboardInset = editing
          ? Math.max(0, document.documentElement.clientHeight - viewport.height)
          : 0;
        root.style.setProperty("--form-keyboard-inset", keyboardInset + "px");
        if (!editing) return;

        const label = field.closest("label")
          ?? (field.id ? root.querySelector('label[for="' + CSS.escape(field.id) + '"]') : null);
        const top = (label ?? field).getBoundingClientRect().top;
        const bottom = field.getBoundingClientRect().bottom;
        const upper = viewport.offsetTop + 16;
        const lower = viewport.offsetTop + viewport.height - 16;
        if (bottom > lower) {
          const delta = bottom - lower;
          window.scrollBy(0, delta);
        } else if (top < upper) {
          window.scrollBy(0, Math.min(0, Math.max(top - upper, bottom - lower)));
        }
      });
    }
    viewport.addEventListener("resize", syncViewport);
    root.addEventListener("focusin", syncViewport);
    root.addEventListener("focusout", syncViewport);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", syncViewport);
      root.removeEventListener("focusin", syncViewport);
      root.removeEventListener("focusout", syncViewport);
    };
  }, []);
  return (
    <main ref={page} className="public-page public-form-page">
      <FormWizard
        downloadUrl={downloadUrl}
        form={form}
        version={version}
        fields={form.fields ?? []}
        clinicName={form.clinicName ?? form.name}
        captureRepository={capture}
      />
    </main>
  );
}
