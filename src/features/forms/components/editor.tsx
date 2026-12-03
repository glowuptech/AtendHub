"use client";
import { FormCapiEditor } from "./form-capi-editor";
import { defaultCompletionMessage } from "../services/completion";
import { PublicFormLink } from "./public-form-link";
import { useClientOrigin } from "@/features/client-domains/settings";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
const subscribe = () => () => {};
import { z } from "zod";
import { Plus, ArrowUp, ArrowDown, Trash2 } from "lucide-react";
import { useDemo } from "@/components/layout/demo-context";
import { useClients } from "@/features/clients/hooks";
import { mutate } from "swr";
import { useForms } from "../hooks";
import {
  Heading,
  Card,
  Denied,
  Badge,
  NavButton,
} from "@/components/layout/shared";
import { Button } from "@/components/ui/button";
import {
  FieldSchema,
  VersionSchema,
  FieldTypeSchema,
  type FieldType,
  type FormDefinition,
  type FormVersion,
  type FormStep,
  type CustomFieldDefinition,
} from "@/domain/schemas";
import { QuestionOptions } from "./question-options";
import { SettingsEditor } from "./settings-editor";
import { EditorAccordion } from "./editor-accordion";
import { FormInsights } from "./form-insights";
import { VisualEditor } from "./visual-editor";
import { FlowEditor } from "./flow-editor";
import { commonQuestion, validateRouting } from "../services/routing";
import {
  createPathDiagnosticReport,
  fieldsForVersion,
  routingSnapshot,
  type PathDiagnosticEvent,
} from "../services/path-diagnostics";
import { PathDiagnostics } from "./path-diagnostics";
import { settingsOf } from "../services/settings";
import { copyStep, duplicateForm } from "../services/duplicate-form";
import { ButtonEventsEditor } from "./button-events-editor";
import { FormWizard } from "./wizard";
const typeLabels: Record<FieldType, string> = {
  short_text: "Texto curto",
  long_text: "Texto longo",
  phone: "Telefone",
  email: "E-mail",
  single_select: "Seleção única",
  image_choice: "Escolha por imagens",
  multi_select: "Múltipla seleção",
  date: "Data",
  boolean: "Sim / não",
  consent: "Aceite",
};
function newStep(fieldId: string, label: string, order: number): FormStep {
  return {
    id: crypto.randomUUID(),
    order,
    title: label,
    description: "",
    buttonLabel: "Continuar",
    actionId: crypto.randomUUID(),
    backActionId: crypto.randomUUID(),
    question: {
      id: crypto.randomUUID(),
      fieldDefinitionId: fieldId,
      label,
      required: true,
      pathIds: [],
      definesPath: false,
    },
  };
}
export function FormEditor({
  clientId: id,
  formId,
}: {
  clientId: string;
  formId?: string;
}) {
  const { setClientId } = useDemo();
  const {
    data: clients,
    isLoading: clientsLoading,
    error: clientsError,
  } = useClients();
  const {
    data: forms,
    isLoading: formsLoading,
    error: formsError,
  } = useForms(id);
  useEffect(() => {
    if (clients?.some((item) => item.id === id)) setClientId(id);
  }, [clients, id, setClientId]);
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const client = clients?.find((item) => item.id === id);
  if (!mounted || clientsLoading || formsLoading)
    return <p role="status">Carregando cliente e formulários…</p>;
  if (clientsError)
    return (
      <p role="alert">
        Não foi possível consultar os clientes autorizados. Tente novamente.
      </p>
    );
  if (!client) return <Denied />;
  if (formsError)
    return (
      <p role="alert">
        Não foi possível consultar os formulários deste cliente.
      </p>
    );
  const source = formId ? forms?.find((form) => form.id === formId) : undefined;
  if (formId && !source) return <Denied />;
  return (
    <EditorWorkspace
      key={`${id}-${formId ?? "new"}`}
      client={client}
      source={source}
    />
  );
}
function prepareEditorForm(
  source: FormDefinition | undefined,
  client: import("@/domain/schemas").Client,
) {
  if (source) {
    const form = structuredClone(source);
    const receivedVersion =
      form.versions.find((item) => item.id === form.activeVersionId) ??
      form.versions.at(-1);
    if (!receivedVersion) throw new Error("Versão recebida ausente.");
    const receivedFields = fieldsForVersion(form, receivedVersion);
    form.fields = receivedFields;
    const receivedVersionIdentity = {
      id: receivedVersion.id,
      number: receivedVersion.number,
      state: receivedVersion.state,
    };
    const sourceFieldIds = source.fields.map((field) => field.id).sort();
    const selectedVersionFieldIds = receivedFields
      .map((field) => field.id)
      .sort();
    const optionPathIds = (definitions: CustomFieldDefinition[]) =>
      definitions.flatMap((field) =>
        field.options.map((option) => ({
          fieldDefinitionId: field.id,
          optionId: option.id,
          pathId: option.pathId,
        })),
      );
    let displayedVersion = receivedVersion;
    const clonedQuestionIds: Array<{ before: string; after: string }> = [];
    if (receivedVersion.state === "snapshot") {
      displayedVersion = {
        ...structuredClone(receivedVersion),
        createdAt: undefined,
        editedAt: undefined,
        id: crypto.randomUUID(),
        number: Math.max(...form.versions.map((item) => item.number)) + 1,
        state: "draft",
        steps: receivedVersion.steps.map((step) => {
          const copy = copyStep(step);
          clonedQuestionIds.push({ before: step.question.id, after: copy.question.id });
          return copy;
        }),
      };
      form.versions.push(displayedVersion);
      form.activeVersionId = displayedVersion.id;
    }
    form.status = "draft";
    return {
      form,
      initialization: {
        source: "formulário recebido pela listagem autenticada",
        receivedActiveVersionId: source.activeVersionId,
        receivedVersion: receivedVersionIdentity,
        displayedVersion: {
          id: displayedVersion.id,
          number: displayedVersion.number,
          state: displayedVersion.state,
        },
        snapshotPreparedForEditing: receivedVersion.state === "snapshot",
        clonedQuestionIds,
        sourceFieldIds,
        selectedVersionFieldIds,
        sourceOptionPathIds: optionPathIds(source.fields),
        selectedVersionOptionPathIds: optionPathIds(receivedFields),
        pathIdsPreserved:
          JSON.stringify(
            receivedVersion.paths.map((path) => path.id).sort(),
          ) ===
          JSON.stringify(displayedVersion.paths.map((path) => path.id).sort()),
      },
    };
  }
  const formId = crypto.randomUUID();
  const versionId = crypto.randomUUID();
  return {
    form: {
      id: formId,
      organizationId: client.organizationId,
      clientId: client.id,
      doctorId: null,
      description: "",
      fields: [],
      name: "Novo formulário",
      slug: `formulario-${formId.slice(0, 8)}`,
      status: "draft" as const,
      activeVersionId: versionId,
      versions: [
        {
          id: versionId,
          formId,
          organizationId: client.organizationId,
          clientId: client.id,
          number: 1,
          state: "draft" as const,
          steps: [],
          paths: [],
          theme: client.branding,
          destination: "demo_success" as const,
          settings: settingsOf(),
          successMessage: defaultCompletionMessage,
        },
      ],
    } satisfies FormDefinition,
    initialization: { source: "formulário novo", receivedVersion: null },
  };
}

export function EditorWorkspace({
  source,
  client,
}: {
  source?: FormDefinition;
  client: import("@/domain/schemas").Client;
}) {
  const origin = useClientOrigin(client.id);
  const clientId = client.id;
  const [initialEditorState, setInitialEditorState] = useState(() =>
    prepareEditorForm(source, client),
  );
  const [draft, setDraft] = useState<FormDefinition>(initialEditorState.form);
  const [diagnosticEvents, setDiagnosticEvents] = useState<
    PathDiagnosticEvent[]
  >(() =>
    source
      ? [
          {
            point: "A",
            label: "GET/listagem: versão recebida",
            details: routingSnapshot(
              source.id,
              source.activeVersionId,
              source.versions.find(
                (item) => item.id === source.activeVersionId,
              ),
              source.fields,
            ),
          },
          {
            point: "B",
            label: "EditorWorkspace: prop source recebida",
            details: {
              formId: source.id,
              activeVersionId: source.activeVersionId,
              versionIds: source.versions.map((item) => item.id),
            },
          },
          {
            point: "C",
            label: "Estado inicial do rascunho",
            details: initialEditorState.initialization,
          },
        ]
      : [],
  );
  const [lastSave, setLastSave] = useState<unknown>({
    status: "não executado",
  });
  const latestDraft = useRef(draft);
  const receivedSource = useRef(source);
  const hasLocalChanges = useRef(false);
  const [failure,setFailure] = useState("");
  const [canCopy,setCanCopy] = useState(false);
  const [copyUrl,setCopyUrl] = useState("");
  const copyIds = useRef<{id:string;version:string} | null>(null);
  const errorBox = useRef<HTMLDivElement>(null);
  const saveLock = useRef(false);
  const fields = draft.fields;
  const [section, setSection] = useState("studio");
  const [historyOpen,setHistoryOpen]=useState(false);
  const [insightsOpen,setInsightsOpen]=useState(false);
  const studioArea=useRef<HTMLDivElement>(null);
  const [activeStep, setActiveStep] = useState("");
  const [saving, setSaving] = useState(false);
  const [publishedSlug, setPublishedSlug] = useState(source?.publishedSlug ?? (source?.status === "demo" ? source.slug : null));
  const [persistedId, setPersistedId] = useState(source?.id ?? "");
  const [mode, setMode] = useState("new"),
    [selected, setSelected] = useState(""),
    [label, setLabel] = useState(""),
    [type, setType] = useState<FieldType>("short_text"),
    [options, setOptions] = useState(""),
    [confirmed, setConfirmed] = useState(false),
    [notice, setNotice] = useState(""),
    [saved, setSaved] = useState(() => {
      const active = source?.versions.find(
        (item) => item.id === source.activeVersionId,
      );
      return Boolean(source && active?.state === "draft");
    }),
    [previewKey, setPreviewKey] = useState(0),
    [previewMode, setPreviewMode] = useState<"mobile" | "wide">("mobile"),
    [previewImageErrorSrc, setPreviewImageErrorSrc] = useState("");
  const recordDiagnostic = useCallback(
    (point: PathDiagnosticEvent["point"], label: string, details: unknown) => {
      setDiagnosticEvents((events) => [
        ...events.slice(-19),
        { point, label, details },
      ]);
    },
    [],
  );
  const recordFlowDiagnostic = useCallback(
    (point: "D" | "E", details: unknown) =>
      recordDiagnostic(
        point,
        point === "D" ? "Props recebidas pelo FlowEditor" : "Checkbox alterado",
        details,
      ),
    [recordDiagnostic],
  );
  function markDirty() {
    hasLocalChanges.current = true;
    setSaved(false);
  }
  useEffect(() => {
    latestDraft.current = draft;
  }, [draft]);
  useEffect(() => {
    if (receivedSource.current === source) return;
    receivedSource.current = source;
    const timer = window.setTimeout(() => {
      if (!source) return;
      const receivedVersion = source.versions.find(
        (item) => item.id === source.activeVersionId,
      );
      recordDiagnostic(
        "A",
        "GET/listagem: atualização recebida",
        routingSnapshot(
          source.id,
          source.activeVersionId,
          receivedVersion,
          source.fields,
        ),
      );
      recordDiagnostic("B", "EditorWorkspace: prop source atualizada", {
        formId: source.id,
        activeVersionId: source.activeVersionId,
        versionIds: source.versions.map((item) => item.id),
      });
      if (hasLocalChanges.current) {
        recordDiagnostic(
          "C",
          "Reidratação ignorada para preservar edição local",
          {
            formId: source.id,
            activeVersionId: source.activeVersionId,
            unsavedLocalChanges: true,
          },
        );
        return;
      }
      setPublishedSlug(source.publishedSlug ?? (source.status === "demo" ? source.slug : null));
      const prepared = prepareEditorForm(source, client);
      setInitialEditorState(prepared);
      setDraft(prepared.form);
      setPersistedId(source.id);
      setSaved(!prepared.initialization.snapshotPreparedForEditing);
      setActiveStep("");
      recordDiagnostic(
        "C",
        "Rascunho reidratado da nova resposta",
        prepared.initialization,
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [client, recordDiagnostic, source]);
  const version = draft.versions.find((v) => v.id === draft.activeVersionId)!;
  const frozen = version.state === "snapshot";
  const previewBackgroundImage = settingsOf(version.settings).appearance
    .backgroundImage;
  const previewImageError = Boolean(
    previewBackgroundImage && previewImageErrorSrc === previewBackgroundImage,
  );
  const diagnosticReport = createPathDiagnosticReport({
    receivedForm: source,
    displayedForm: draft,
    receivedActiveVersionId: source?.activeVersionId,
    initialization: initialEditorState.initialization,
    events: diagnosticEvents,
    lastSave,
  });
  function updateVersion(change: Partial<FormVersion>) {
    markDirty();
    setDraft((f) => ({
      ...f,
      versions: f.versions.map((v) =>
        v.id === f.activeVersionId ? { ...v, ...change } : v,
      ),
    }));
  }
  function updateStep(id: string, change: Partial<FormStep>) {
    updateVersion({
      steps: version.steps.map((s) => (s.id === id ? { ...s, ...change } : s)),
    });
  }
  async function saveRecoveryCopy() {
    if (saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    try {
      copyIds.current ??= { id: crypto.randomUUID(), version: crypto.randomUUID() };
      const { id, version } = copyIds.current;
      const copy = duplicateForm(draft, id, version);
      const response = await fetch("/api/forms", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ form:copy, publish:false }) });
      const result = await response.json();
      if (!response.ok) throw new Error([result.error, result.supportId].filter(Boolean).join(" · ") || "Falha ao salvar a cópia.");
      setCopyUrl(`/app/clientes/${clientId}/formularios/${id}/editar`);
      setFailure("Cópia salva como rascunho. Abra a cópia para continuar editando.");
      setCanCopy(false);
      void mutate(`/api/forms?clientId=${encodeURIComponent(clientId)}`);
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Falha ao salvar a cópia.");
    } finally { setSaving(false); saveLock.current=false; }
  }
  async function save(snapshot = false) {
    if (saveLock.current) return;
    saveLock.current = true;
    setFailure(""); setCanCopy(false); setCopyUrl(""); setNotice("");
    const submittedDraft = draft;
    const submittedVersion = submittedDraft.versions.find(
      (item) => item.id === submittedDraft.activeVersionId,
    );
    const requestSnapshot = routingSnapshot(
      submittedDraft.id,
      submittedDraft.activeVersionId,
      submittedVersion,
      submittedDraft.fields,
    );
    setLastSave({ status: "enviando", request: requestSnapshot });
    setSaving(true);
    try {
      if (snapshot && submittedVersion) {
        try {
          validateRouting(submittedVersion, submittedDraft.fields);
        } catch (cause) {
          setSection(submittedVersion.visualFlow ? "studio" : "flow");
          throw cause;
        }
      }
      const response = await fetch(
        persistedId ? `/api/forms/${persistedId}` : "/api/forms",
        {
          method: persistedId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientId,
            form: { ...submittedDraft, versions: [VersionSchema.parse(submittedVersion)] },
            publish: snapshot,
            expectedUpdatedAt: submittedDraft.updatedAt,
          }),
        },
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setCanCopy(response.status === 409);
        throw new Error([result.error || `Falha ao salvar (HTTP ${response.status}).`,result.supportId && `Suporte: ${result.supportId}`].filter(Boolean).join(" "));
      }
      const returnedVersion = (result as FormDefinition).versions?.find(
        (item) => item.id === result.activeVersionId,
      );
      const expectedLinks = (submittedVersion?.steps ?? []).map((step) => ({
        id: step.question.id,
        paths: [...step.question.pathIds].sort(),
        router: step.question.definesPath,
        common: commonQuestion(step.question),
      }));
      const returnedLinks = returnedVersion?.steps.map((step) => ({
        id: step.question.id,
        paths: [...step.question.pathIds].sort(),
        router: step.question.definesPath,
        common: commonQuestion(step.question),
      }));
      const responseSnapshot = routingSnapshot(
        result.id,
        result.activeVersionId,
        returnedVersion,
        result.fields ?? [],
      );
      // JSONB can reorder object keys. Compare the actual graph after persistence.
      const sortedKeys = (_key: string, value: unknown) => value && typeof value === "object" && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))) : value;
      const graphConfirmed=JSON.stringify(submittedVersion?.visualFlow,sortedKeys)===JSON.stringify(returnedVersion?.visualFlow,sortedKeys);
      if (!graphConfirmed || JSON.stringify(expectedLinks) !== JSON.stringify(returnedLinks)) {
        setLastSave({
          status: "resposta divergente",
          request: requestSnapshot,
          response: responseSnapshot,
          httpStatus: response.status,
        });
        recordDiagnostic("F", "Resposta de salvamento divergente", {
          request: requestSnapshot,
          response: responseSnapshot,
        });
        throw new Error(
          "O servidor não confirmou os caminhos das perguntas. Suas marcações foram mantidas neste editor. Tente salvar novamente; não feche esta página.",
        );
      }
      setPersistedId(result.id);
      const unchanged = latestDraft.current === submittedDraft;
      setPublishedSlug(result.publishedSlug ?? (result.status === "demo" ? result.slug : null));
      if (unchanged) setDraft(result);
      else
        setDraft((current) => ({
          ...current,
          id: result.id,
          updatedAt: result.updatedAt,
          activeVersionId: result.activeVersionId,
          versions: current.versions.map((item) =>
            item.id === current.activeVersionId
              ? { ...item, id: result.activeVersionId, formId: result.id }
              : item,
          ),
        }));
      await mutate(
        `/api/forms?clientId=${encodeURIComponent(clientId)}`,
        (cached: FormDefinition[] | undefined) =>
          cached
            ? [...cached.filter((item) => item.id !== result.id), result]
            : [result],
        { revalidate: false },
      );
      hasLocalChanges.current = !unchanged;
      setSaved(unchanged);
      setLastSave({
        status: "confirmado",
        httpStatus: response.status,
        request: requestSnapshot,
        response: responseSnapshot,
      });
      recordDiagnostic("F", "Salvamento confirmado", {
        httpStatus: response.status,
        request: requestSnapshot,
        response: responseSnapshot,
      });
      setNotice(
        snapshot
          ? "Formulário publicado. A versão anterior permanece preservada."
          : "Formulário salvo como rascunho.",
      );
    } catch (e) {
      const message =
        e instanceof z.ZodError
          ? e.issues[0].message
          : e instanceof Error
            ? e.message
            : "Verifique os campos.";
      setLastSave((previous: unknown) => ({
        ...(previous && typeof previous === "object" ? previous : {}),
        status: "falhou",
        request: requestSnapshot,
        error: message,
      }));
      recordDiagnostic("F", "Salvamento falhou", {
        request: requestSnapshot,
        error: message,
      });
      setSaved(false);
      hasLocalChanges.current = true;
      setFailure(message);
      requestAnimationFrame(() => errorBox.current?.focus());
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }
  return (
    <>
      <Heading
        eyebrow={client.name}
        title={source ? "Editor de formulário" : "Novo formulário"}
        description="Perguntas e respostas conectadas ao cadastro do cliente."
        action={
          <NavButton href={`/app/clientes/${clientId}/formularios`}>
            Voltar aos formulários
          </NavButton>
        }
      />
      <div className="actions studio-header">
        <Badge>{publishedSlug ? "Publicado" : "Rascunho"}</Badge>
        <Button variant="ghost" onClick={()=>setSection("identity")}>{client.doctors.find(d=>d.id===draft.doctorId)?.name ?? "Sem profissional específico"}</Button>
        <Button variant="outline" aria-expanded={historyOpen} onClick={()=>setHistoryOpen(!historyOpen)}>Histórico de versões</Button>
        <Button variant="outline" onClick={()=>{if(document.fullscreenElement)void document.exitFullscreen();else void studioArea.current?.requestFullscreen().catch(()=>setNotice("O navegador não permitiu ampliar o editor."))}}>Ampliar editor</Button>
        {persistedId&&<Button variant="outline" aria-expanded={insightsOpen} onClick={()=>setInsightsOpen(!insightsOpen)}>Insights</Button>}
        {publishedSlug && <PublicFormLink key={publishedSlug} origin={origin} slug={publishedSlug}/>}
      </div>
      {insightsOpen&&persistedId&&<FormInsights id={persistedId} versions={draft.versions}/>}
      {historyOpen&&<section className="card"><h3>Histórico de versões</h3>
        {draft.updatedAt&&<p>Última alteração · {new Date(draft.updatedAt).toLocaleString("pt-BR")}</p>}
        {[...draft.versions].reverse().map(v=><p key={v.id}>Versão {v.number} · {v.state==="snapshot"?"Publicada":"Rascunho"}{v.editedAt?" · Salva em "+new Date(v.editedAt).toLocaleString("pt-BR"):v.createdAt&&" · Criada em "+new Date(v.createdAt).toLocaleString("pt-BR")}</p>)}</section>}
      <div className="actions editor-save-bar">
        {frozen&&<Button onClick={()=>{const prepared=prepareEditorForm(draft,client);setDraft(prepared.form);setInitialEditorState(prepared);markDirty();setSection("studio")}}>Editar em novo rascunho</Button>}
        <Button disabled={frozen || saving} onClick={() => save(true)}>
          {saving ? "Salvando…" : "Salvar e publicar"}
        </Button>
        <Button variant="outline" disabled={frozen || saving} onClick={() => save()}>
          Salvar rascunho
        </Button>
        {failure && <div role="alert" tabIndex={-1} ref={errorBox} className="form-save-error">
          <strong>{copyUrl ? "Rascunho de recuperação" : "O formulário não foi salvo"}</strong>
          <p>{failure}</p>
          {!copyUrl && <Button variant="outline" onClick={() => {
            const url = URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)],{type:"application/json"}));
            const link = document.createElement("a");
            link.href=url; link.download=`rascunho-${draft.id}.json`; link.click();
            window.setTimeout(()=>URL.revokeObjectURL(url),1000);
          }}>Baixar backup desta edição</Button>}
          {canCopy && <Button variant="outline" disabled={saving} onClick={saveRecoveryCopy}>Salvar minhas alterações em uma cópia</Button>}
          {copyUrl && <NavButton href={copyUrl}>Abrir cópia salva</NavButton>}
        </div>}
        <span className="muted">
          {failure ? "" : saved
            ? "Alterações salvas"
            : "Rascunho — salve para manter as alterações"}
        </span>
      </div>
      <p role="status" className="notice">
        {notice}
      </p>

      <PathDiagnostics report={diagnosticReport} />
      <nav className="studio-sections" aria-label="Seções do formulário">{[
        ["studio","Editor visual"],["identity","01 Identidade"],["presentation","02 Apresentação"],["contacts","03 Contatos"],["appearance","04 Aparência"],
        ...(!version.visualFlow?[["flow","05 Caminhos"],["questions","06 Perguntas"]]:[]),["tracking","07 Eventos e integrações"]
      ].map(([id,label])=><button key={id} type="button" aria-expanded={section===id} aria-pressed={section===id} onClick={()=>setSection(id)}>{label}</button>)}</nav>
      <div ref={studioArea} className={`editor-grid studio-grid preview-${previewMode}`}>
        <div className="editor-fields studio-fields">
          {section==="studio"&&<VisualEditor key={version.id} version={version} fields={fields} disabled={frozen||saving} contacts={()=>setSection("contacts")} change={(next,nextFields)=>{
            markDirty();setDraft(current=>({...current,fields:nextFields,versions:current.versions.map(v=>v.id===current.activeVersionId?next:v)}));
          }}/>}
          <EditorAccordion
            id="identity"
            number="01"
            title="Identidade"
            description="Nome, link e profissional"
            color="#2563eb"
            open={section === "identity"}
            onToggle={() =>
              setSection(section === "identity" ? "" : "identity")
            }
          >
            {" "}
            <div id="editor-identity">
              <Card title="Identidade e destino">
                <label>
                  Profissional vinculado
                  <select
                    disabled={frozen || saving}
                    value={draft.doctorId ?? ""}
                    onChange={(e) => {
                      markDirty();
                      setDraft({ ...draft, doctorId: e.target.value || null });
                    }}
                  >
                    <option value="">
                      Todos / sem profissional específico
                    </option>
                    {client.doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Nome do formulário
                  <input
                    disabled={frozen || saving}
                    value={draft.name}
                    onChange={(e) => {
                      markDirty();
                      setDraft({ ...draft, name: e.target.value });
                    }}
                  />
                </label>
                <label>
                  Slug
                  <input
                    disabled={frozen || saving}
                    value={draft.slug}
                    onChange={(e) => {
                      markDirty();
                      setDraft({ ...draft, slug: e.target.value });
                    }}
                  />
                </label>
                <label>
                  Mensagem de conclusão
                  <input
                    disabled={frozen || saving}
                    value={version.successMessage}
                    onChange={(e) =>
                      updateVersion({ successMessage: e.target.value })
                    }
                  />
                </label>
                <Badge>
                  Versão {version.number} · {frozen ? "ativa" : "rascunho"}
                </Badge>
              </Card>
            </div>
          </EditorAccordion>
          <EditorAccordion
            id="presentation"
            number="02"
            title="Apresentação"
            description="Tela inicial, texto e botão de início"
            color="#7c3aed"
            open={section === "presentation"}
            onToggle={() =>
              setSection(section === "presentation" ? "" : "presentation")
            }
          >
            <SettingsEditor
              value={version.settings}
              onChange={(settings) => updateVersion({ settings })}
              disabled={frozen || saving}
              section="presentation"
            />
          </EditorAccordion>
          <EditorAccordion
            id="contacts"
            number="03"
            title="Contatos"
            description="Nome, telefone e e-mail"
            color="#0f766e"
            open={section === "contacts"}
            onToggle={() =>
              setSection(section === "contacts" ? "" : "contacts")
            }
          >
            <SettingsEditor
              value={version.settings}
              onChange={(settings) => updateVersion({ settings })}
              disabled={frozen || saving}
              section="contacts"
            />
          </EditorAccordion>
          <EditorAccordion
            id="appearance"
            number="04"
            title="Aparência"
            description="Cores, fonte e imagem de fundo"
            color="#b45309"
            open={section === "appearance"}
            onToggle={() =>
              setSection(section === "appearance" ? "" : "appearance")
            }
          >
            <SettingsEditor
              value={version.settings}
              onChange={(settings) => updateVersion({ settings })}
              disabled={frozen || saving}
              section="appearance"
            />
          </EditorAccordion>
          <EditorAccordion
            id="flow"
            number="05"
            title="Caminhos"
            description="Direcionamento conforme a resposta"
            color="#be185d"
            open={section === "flow"}
            onToggle={() => setSection(section === "flow" ? "" : "flow")}
          >
            {" "}
            <fieldset disabled={frozen || saving} className="flow-editor-shell">
              <FlowEditor
                version={version}
                fields={fields}
                receivedActiveVersionId={source?.activeVersionId}
                onDiagnostic={recordFlowDiagnostic}
                onChange={(next, nextFields) => {
                  markDirty();
                  setPreviewKey((key) => key + 1);
                  setDraft((current) => ({
                    ...current,
                    fields: nextFields,
                    versions: current.versions.map((v) =>
                      v.id === current.activeVersionId ? next : v,
                    ),
                  }));
                }}
              />
            </fieldset>
          </EditorAccordion>
          <EditorAccordion
            id="questions"
            number="06"
            title="Perguntas"
            description="Adicionar, editar e ordenar perguntas"
            color="#4338ca"
            open={section === "questions"}
            onToggle={() =>
              setSection(section === "questions" ? "" : "questions")
            }
          >
            {" "}
            <div id="editor-questions">
              <Card title="Etapas e perguntas">
                {!version.steps.length && (
                  <p>Adicione a primeira pergunta abaixo.</p>
                )}
                <p className="muted">
                  Edite uma pergunta por vez. Configure os desvios somente em
                  Caminhos.
                </p>
                {version.steps.map((s, i) => (
                  <details
                    className="question-editor-item"
                    key={s.id}
                    open={activeStep === s.id}
                  >
                    <summary
                      onClick={(e) => {
                        e.preventDefault();
                        setActiveStep(activeStep === s.id ? "" : s.id);
                      }}
                    >
                      {i + 1}. {s.question.label || "Pergunta sem título"}
                      <span className="muted">
                        {s.question.definesPath
                          ? "Escolhe o caminho"
                          : s.question.pathIds.length
                            ? s.question.pathIds
                                .map(
                                  (id) =>
                                    version.paths.find((p) => p.id === id)
                                      ?.name ?? "Caminho inválido",
                                )
                                .join(", ")
                            : commonQuestion(s.question) ? "Comum a todos" : "Fora dos caminhos"}
                      </span>
                    </summary>
                    <fieldset
                      className="step-editor"
                      key={s.id}
                      disabled={frozen || saving}
                    >
                      <legend>Editar pergunta {i + 1}</legend>
                      <label>
                        Pergunta
                        <input
                          value={s.question.label}
                          onChange={(e) =>
                            updateStep(s.id, {
                              question: {
                                ...s.question,
                                label: e.target.value,
                              },
                            })
                          }
                        />
                      </label>
                      {fields.find(
                        (f) => f.id === s.question.fieldDefinitionId,
                      ) && (
                        <QuestionOptions
                          key={s.question.fieldDefinitionId}
                          field={fields.find(
                            (f) => f.id === s.question.fieldDefinitionId,
                          )!}
                          onSave={(field) => {
                            markDirty();
                            setDraft((current) => ({
                              ...current,
                              fields: current.fields.map((item) =>
                                item.id === field.id ? field : item,
                              ),
                            }));
                          }}
                        />
                      )}
                      <details>
                        <summary>Texto de apoio, botão e evento</summary>
                        <label>
                          Descrição
                          <input
                            value={s.description}
                            onChange={(e) =>
                              updateStep(s.id, { description: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Rótulo do botão
                          <input
                            value={s.buttonLabel}
                            onChange={(e) =>
                              updateStep(s.id, { buttonLabel: e.target.value })
                            }
                          />
                        </label>

                        <label>
                          Evento Meta desta etapa (opcional)
                          <input
                            title="PageView e Lead são configurados em Eventos e integrações."
                            placeholder="Ex.: EtapaCincoConcluida"
                            value={s.metaEvent ?? ""}
                            onChange={(e) =>
                              updateStep(s.id, { metaEvent: e.target.value })
                            }
                          />
                        </label>
                      </details>
                      <label className="check-option">
                        <input
                          type="checkbox"
                          checked={s.question.required}
                          onChange={(e) =>
                            updateStep(s.id, {
                              question: {
                                ...s.question,
                                required: e.target.checked,
                              },
                            })
                          }
                        />
                        Obrigatória
                      </label>
                      <div className="actions">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Mover etapa ${i + 1} para cima`}
                          disabled={i === 0}
                          onClick={() => {
                            const steps = [...version.steps];
                            [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]];
                            updateVersion({
                              steps: steps.map((s, j) => ({ ...s, order: j })),
                            });
                          }}
                        >
                          <ArrowUp size={15} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Mover etapa ${i + 1} para baixo`}
                          disabled={i === version.steps.length - 1}
                          onClick={() => {
                            const steps = [...version.steps];
                            [steps[i + 1], steps[i]] = [steps[i], steps[i + 1]];
                            updateVersion({
                              steps: steps.map((s, j) => ({ ...s, order: j })),
                            });
                          }}
                        >
                          <ArrowDown size={15} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Remover etapa ${i + 1}`}
                          onClick={() =>
                            updateVersion({
                              steps: version.steps
                                .filter((t) => t.id !== s.id)
                                .map((s, j) => ({ ...s, order: j })),
                            })
                          }
                        >
                          <Trash2 size={15} />
                        </Button>
                      </div>
                    </fieldset>
                  </details>
                ))}
              </Card>
              <Card title="Adicionar pergunta">
                <fieldset disabled={frozen || saving}>
                  <details>
                    <summary>Avançado: reutilizar campo existente</summary>
                    <label>
                      Vínculo com o catálogo
                      <select
                        value={mode}
                        onChange={(e) => {
                          setMode(e.target.value);
                          setConfirmed(false);
                        }}
                      >
                        <option value="reuse">
                          Reutilizar definição existente
                        </option>
                        <option value="new">Criar nova definição</option>
                      </select>
                    </label>
                  </details>
                  {mode === "reuse" ? (
                    <>
                      <label>
                        Campo desta clínica
                        <select
                          value={selected}
                          onChange={(e) => {
                            setSelected(e.target.value);
                            setConfirmed(false);
                          }}
                        >
                          <option value="">Selecione um campo</option>
                          {fields.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.label} · {f.stableKey}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="check-option">
                        <input
                          type="checkbox"
                          checked={confirmed}
                          onChange={(e) => setConfirmed(e.target.checked)}
                        />
                        Confirmo a reutilização deste campo no mesmo cliente.
                      </label>
                    </>
                  ) : (
                    <>
                      <label>
                        Nome do campo
                        <input
                          value={label}
                          onChange={(e) => setLabel(e.target.value)}
                        />
                      </label>
                      <label>
                        Tipo
                        <select
                          value={type}
                          onChange={(e) => setType(e.target.value as FieldType)}
                        >
                          {FieldTypeSchema.options.map((t) => (
                            <option value={t} key={t}>
                              {typeLabels[t]}
                            </option>
                          ))}
                        </select>
                      </label>
                      {[
                        "single_select",
                        "image_choice",
                        "multi_select",
                      ].includes(type) && (
                        <label>
                          Opções, uma por linha
                          <textarea
                            value={options}
                            onChange={(e) => setOptions(e.target.value)}
                          />
                        </label>
                      )}
                    </>
                  )}
                  <Button
                    disabled={mode === "reuse" && (!confirmed || !selected)}
                    onClick={() => {
                      try {
                        let field: CustomFieldDefinition;
                        if (mode === "reuse") {
                          if (!confirmed)
                            throw Error("Confirme a reutilização");
                          field =
                            fields.find((item) => item.id === selected) ??
                            (() => {
                              throw Error("Campo não encontrado.");
                            })();
                        } else {
                          field = FieldSchema.parse({
                            id: crypto.randomUUID(),
                            organizationId: client.organizationId,
                            clientId,
                            stableKey: `campo_${crypto.randomUUID().replaceAll("-", "")}`,
                            label,
                            type,
                            sensitivity: "ordinary",
                            options: (
                              options ||
                              ([
                                "single_select",
                                "image_choice",
                                "multi_select",
                              ].includes(type)
                                ? "Opção 1\nOpção 2"
                                : "")
                            )
                              .split("\n")
                              .map((s) => s.trim())
                              .filter(Boolean)
                              .map((s, i) => ({
                                id: `option-${i + 1}`,
                                label: s,
                              })),
                          });
                        }
                        if (
                          version.steps.some(
                            (s) => s.question.fieldDefinitionId === field.id,
                          )
                        )
                          throw Error("Este campo já está no formulário");
                        const step = newStep(
                          field.id,
                          field.label,
                          version.steps.length,
                        );
                        step.question.selectedPathsOnly = version.steps.some((s) => s.question.definesPath);
                        markDirty();
                        setDraft((current) => ({
                          ...current,
                          fields: current.fields.some((f) => f.id === field.id)
                            ? current.fields
                            : [...current.fields, field],
                          versions: current.versions.map((v) =>
                            v.id === current.activeVersionId
                              ? { ...v, steps: [...v.steps, step] }
                              : v,
                          ),
                        }));
                        setActiveStep(step.id);
                        setLabel("");
                        setOptions("");
                        setNotice(
                          "Pergunta adicionada. Edite as opções acima; os caminhos ficam em Caminhos.",
                        );
                        setConfirmed(false);
                      } catch (e) {
                        setNotice(
                          e instanceof z.ZodError
                            ? e.issues[0].message
                            : e instanceof Error
                              ? e.message
                              : "Verifique o campo",
                        );
                      }
                    }}
                  >
                    <Plus size={16} />
                    Adicionar pergunta
                  </Button>
                </fieldset>
              </Card>
            </div>
          </EditorAccordion>
          <EditorAccordion
            id="tracking"
            number="07"
            title="Eventos e integrações"
            description="Pixel e configurações avançadas"
            color="#475569"
            open={section === "tracking"}
            onToggle={() =>
              setSection(section === "tracking" ? "" : "tracking")
            }
          >
            <SettingsEditor
              value={version.settings}
              onChange={(settings) => updateVersion({ settings })}
              disabled={frozen || saving}
              section="tracking"
            />
            <FormCapiEditor key={persistedId} formId={persistedId} pixel={version.settings?.tracking?.pixelId ?? ""} />
            <ButtonEventsEditor
              version={version}
              disabled={frozen || saving}
              onSettings={(settings) => updateVersion({ settings })}
              onStepEvent={(id, metaEvent) => updateStep(id, { metaEvent })}
            />
          </EditorAccordion>
          {saved && (
            <NavButton
              href={`/app/clientes/${clientId}/formularios/${draft.id}/preview`}
            >
              Abrir prévia salva
            </NavButton>
          )}
        </div>
        <aside className="editor-preview">
          <div className="section-caption">
            <strong>Prévia mobile</strong>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setPreviewKey((k) => k + 1)}
            >
              Atualizar prévia
            </Button>
          </div>
          <div
            className="preview-device-controls"
            aria-label="Tamanho da prévia"
          >
            <Button
              size="sm"
              variant={previewMode === "mobile" ? "default" : "ghost"}
              aria-pressed={previewMode === "mobile"}
              onClick={() => setPreviewMode("mobile")}
            >
              Celular
            </Button>
            <Button
              size="sm"
              variant={previewMode === "wide" ? "default" : "ghost"}
              aria-pressed={previewMode === "wide"}
              onClick={() => setPreviewMode("wide")}
            >
              Ampliada
            </Button>
          </div>
          {previewImageError && (
            <p className="preview-image-error" role="alert">
              A imagem de fundo não pôde ser carregada nesta prévia. Selecione
              outra imagem PNG, JPEG ou WebP.
            </p>
          )}
          <div className="phone-frame">
            <FormWizard
              key={`${previewKey}-${settingsOf(version.settings).contactPosition}-${settingsOf(version.settings).introduction.mode}-${version.steps.map((s) => s.id).join()}`}
              compact
              form={draft}
              version={version}
              fields={fields}
              clinicName={client.name}
              onBackgroundImageError={() =>
                setPreviewImageErrorSrc(previewBackgroundImage)
              }
              onBackgroundImageLoad={() => setPreviewImageErrorSrc("")}
            />
          </div>
        </aside>
      </div>
    </>
  );
}
