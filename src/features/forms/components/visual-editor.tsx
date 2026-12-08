"use client";
import { CompletionMaterial } from "./completion-material";
import {
  useMemo,
  useRef,
  useState,
  useEffect,
  type ComponentType,
} from "react";
import {
  Search,
  Contact,
  Flag,
  TextCursorInput,
  AlignLeft,
  CircleDot,
  Images,
  ListChecks,
  Phone,
  Mail,
  Calendar,
  GitBranch,
  CheckSquare,
} from "lucide-react";
import {
  FieldSchema,
  type CustomFieldDefinition,
  type FieldType,
  type FormStep,
  type FormVersion,
} from "@/domain/schemas";
import { settingsOf } from "../services/settings";
import {
  keyOf,
  ports,
  fromLegacy,
  flowIssues,
  END,
  CONTACT,
  type VisualFlow,
  type Point,
} from "../services/visual-flow";
import { FlowCanvas, type CanvasNode } from "./flow-canvas";
import { QuestionOptions } from "./question-options";
import css from "./visual-editor.module.css";

const blocks: {
  type: FieldType | string;
  name: string;
  detail: string;
  icon: ComponentType<{ size: number }>;
  group: string;
}[] = [
  {
    type: CONTACT,
    name: "Cadastro do lead",
    detail: "Reúne os dados de contato antes ou depois das perguntas.",
    icon: Contact,
    group: "Etapas do formulário",
  },
  {
    type: END,
    name: "Conclusão",
    detail: "Mostra a mensagem final após o envio.",
    icon: Flag,
    group: "Etapas do formulário",
  },
  {
    type: "single_select",
    name: "Escolha única",
    detail: "Encaminha cada resposta para uma próxima etapa.",
    icon: CircleDot,
    group: "Perguntas de escolha",
  },
  {
    type: "image_choice",
    name: "Escolha por imagens",
    detail: "Apresenta alternativas com foto e legenda.",
    icon: Images,
    group: "Perguntas de escolha",
  },
  {
    type: "multi_select",
    name: "Múltipla seleção",
    detail: "Permite marcar várias alternativas na mesma pergunta.",
    icon: ListChecks,
    group: "Perguntas de escolha",
  },
  {
    type: "boolean",
    name: "Sim / não",
    detail: "Permite escolher um destino para cada resposta.",
    icon: GitBranch,
    group: "Perguntas de escolha",
  },
  {
    type: "short_text",
    name: "Texto curto",
    detail: "Recebe uma resposta de uma linha.",
    icon: TextCursorInput,
    group: "Respostas abertas",
  },
  {
    type: "long_text",
    name: "Texto longo",
    detail: "Dá espaço para uma resposta detalhada.",
    icon: AlignLeft,
    group: "Respostas abertas",
  },
  {
    type: "phone",
    name: "Telefone",
    detail: "Solicita um telefone com DDD.",
    icon: Phone,
    group: "Respostas abertas",
  },
  {
    type: "email",
    name: "E-mail",
    detail: "Solicita um endereço de e-mail.",
    icon: Mail,
    group: "Respostas abertas",
  },
  {
    type: "date",
    name: "Data",
    detail: "Permite escolher uma data no calendário.",
    icon: Calendar,
    group: "Respostas abertas",
  },
  {
    type: "consent",
    name: "Aceite",
    detail: "Registra a confirmação de uma declaração.",
    icon: CheckSquare,
    group: "Respostas abertas",
  },
];
const nameOf = (type?: string) =>
  blocks.find((b) => b.type === type)?.name ?? "Pergunta";
const normalize = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f-]/g, "")
    .toLowerCase();
interface Props {
  commands?: import("react").ReactNode;
  version: FormVersion;
  fields: CustomFieldDefinition[];
  disabled: boolean;
  change: (v: FormVersion, f: CustomFieldDefinition[]) => void;
  contacts: () => void;
}
function automaticLayout(graph: VisualFlow, steps: FormStep[]) {
  const keys = steps.map(keyOf),
    levels = new Map<string, number>(),
    queue = graph.start ? [graph.start] : [];
  if (graph.start) levels.set(graph.start, 1);
  for (let i = 0; i < queue.length; i++) {
    const key = queue[i];
    for (const edge of Object.values(graph.exits[key] ?? {})) {
      for (const target of [edge.to, ...Object.values(edge.byPath ?? {})])
        if (target && target !== END && !levels.has(target)) {
          levels.set(target, (levels.get(key) ?? 0) + 1);
          queue.push(target);
        }
    }
  }
  const positions: Record<string, Point> = {},
    heights = new Map<number, number>();
  let max = 1;
  for (const key of keys) {
    const level = levels.get(key) ?? 0;
    max = Math.max(max, level);
    const y = heights.get(level) ?? 45;
    positions[key] = { x: level * 286, y };
    heights.set(
      level,
      y + 145 + Object.keys(graph.exits[key] ?? {}).length * 32,
    );
  }
  positions[END] = { x: (max + 2) * 286, y: 45 };
  return positions;
}
export function VisualEditor({
  version,
  fields,
  disabled,
  commands,
  change,
  contacts,
}: Props) {
  const graph = useMemo(
    () => version.visualFlow ?? fromLegacy(version, fields),
    [version, fields],
  );
  const defaults = useMemo(
    () => automaticLayout(graph, version.steps),
    [graph, version.steps],
  );
  const settings = settingsOf(version.settings),
    hasContact = Object.values(settings.contacts).some((c) => c.enabled),
    atStart = settings.contactPosition === "start";
  const point = (key: string) =>
    graph.positions[key] ??
    defaults[key] ?? { x: atStart ? 0 : defaults[END].x - 286, y: 45 };
  const [query, setQuery] = useState(""),
    [selection, select] = useState<{ key: string; port?: string } | null>(null),
    [showIssues, toggleIssues] = useState(false),
    [message, setMessage] = useState(""),
    [reuse, setReuse] = useState("");
  const [undo, setUndo] = useState<{
    before: FormVersion;
    after: FormVersion;
  } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (selection && !dialog.current?.open) dialog.current?.showModal();
    if (!selection && dialog.current?.open) dialog.current.close();
  }, [selection]);
  const issues = useMemo(
    () => flowIssues(version, fields, graph),
    [version, fields, graph],
  );
  const all = version.steps,
    step = all.find((s) => keyOf(s) === selection?.key),
    field = fields.find((f) => f.id === step?.question.fieldDefinitionId);
  const lookup = (id: string) => all.find((s) => keyOf(s) === id);
  function commit(
    g: VisualFlow,
    steps = all,
    definitions = fields,
    patch: Partial<FormVersion> = {},
  ) {
    const next = {
      ...version,
      ...patch,
      visualFlow: {
        ...g,
        positions: {
          ...Object.fromEntries(all.map((s) => [keyOf(s), point(keyOf(s))])),
          [END]: point(END),
          ...g.positions,
        },
      },
      steps: steps.map((s, i) => (s.order === i ? s : { ...s, order: i })),
    };
    change(next, definitions);
    return next;
  }
  function place(id: string, p: Point) {
    commit({ ...graph, positions: { ...graph.positions, [id]: p } });
  }
  function setEdge(
    key: string,
    port: string,
    to: string | null,
    event?: string,
  ) {
    if (to === CONTACT) {
      if (atStart) {
        setMessage(
          "O cadastro vem antes das perguntas. Escolha uma pergunta ou a conclusão.",
        );
        return;
      }
      to = END;
    }
    const prev = graph.exits[key]?.[port];
    const edge =
      event === undefined
        ? { to, event: prev?.event }
        : { ...prev, to: prev?.to ?? null, event };
    commit({
      ...graph,
      exits: { ...graph.exits, [key]: { ...graph.exits[key], [port]: edge } },
    });
    setMessage("");
  }
  function newQuestion(
    type: FieldType,
    at: Point,
    original?: FormStep,
    existing?: CustomFieldDefinition,
  ) {
    const base = fields.find(
        (f) => f.id === original?.question.fieldDefinitionId,
      ),
      label = original?.question.label ?? existing?.label ?? "Nova pergunta";
    const definition =
      existing ??
      FieldSchema.parse({
        ...base,
        id: crypto.randomUUID(),
        organizationId: version.organizationId,
        clientId: version.clientId,
        stableKey: "campo_" + crypto.randomUUID().replaceAll("-", ""),
        label: base?.label ?? label,
        type,
        sensitivity: "ordinary",
        options: base
          ? base.options.map((o) => ({
              ...o,
              id: crypto.randomUUID(),
              pathId: null,
            }))
          : ["single_select", "multi_select", "image_choice"].includes(type)
            ? ["Opção 1", "Opção 2"].map((label) => ({
                id: crypto.randomUUID(),
                label,
              }))
            : [],
      });
    const item: FormStep = {
      id: crypto.randomUUID(),
      order: all.length,
      title: label,
      description: original?.description ?? "",
      buttonLabel: original?.buttonLabel ?? "Continuar",
      metaEvent: original?.metaEvent,
      actionId: crypto.randomUUID(),
      backActionId: crypto.randomUUID(),
      question: {
        id: crypto.randomUUID(),
        fieldDefinitionId: definition.id,
        label,
        required: original?.question.required ?? true,
        definesPath: false,
        pathIds: [],
      },
    };
    const id = keyOf(item),
      first = !all.length;
    const exits = Object.fromEntries(
      ports(item, definition).map((p) => [
        p.id,
        { to: first && graph.conclusion ? END : null },
      ]),
    );
    commit(
      {
        ...graph,
        start: graph.start ?? id,
        positions: { ...graph.positions, [id]: at },
        exits: { ...graph.exits, [id]: exits },
      },
      [...all, item],
      existing ? fields : [...fields, definition],
    );
    select({ key: id });
  }
  function add(type: string, p?: Point) {
    if (disabled || !blocks.some((b) => b.type === type)) return;
    const last = all.at(-1),
      anchor = last ? point(keyOf(last)) : { x: 0, y: 0 },
      at = p ?? {
        x: anchor.x,
        y:
          anchor.y +
          160 +
          (last
            ? ports(
                last,
                fields.find((f) => f.id === last.question.fieldDefinitionId),
              ).length * 32
            : 0),
      };
    if (type === CONTACT) {
      if (!hasContact) {
        const updated = settingsOf(settings);
        updated.contacts = {
          ...settings.contacts,
          name: { ...settings.contacts.name, enabled: true },
          phone: { ...settings.contacts.phone, enabled: true },
        };
        commit(
          {
            ...graph,
            positions: { ...graph.positions, [CONTACT]: p ?? point(CONTACT) },
          },
          all,
          fields,
          { settings: updated },
        );
      } else contacts();
      return;
    }
    if (type === END) {
      if (graph.conclusion) select({ key: END });
      else
        commit({
          ...graph,
          conclusion: true,
          positions: { ...graph.positions, [END]: p ?? point(END) },
        });
      return;
    }
    newQuestion(type as FieldType, at);
  }
  function remove(key: string) {
    if (
      !window.confirm(
        "Excluir esta caixa e desconectar as linhas ligadas a ela?",
      )
    )
      return;
    const g = structuredClone(graph);
    delete g.positions[key];
    delete g.exits[key];
    if (g.start === key) g.start = null;
    const patch: Partial<FormVersion> = {};
    if (key === END) g.conclusion = false;
    if (key === CONTACT)
      patch.settings = {
        ...settings,
        contacts: {
          name: { ...settings.contacts.name, enabled: false },
          phone: { ...settings.contacts.phone, enabled: false },
          email: { ...settings.contacts.email, enabled: false },
        },
      };
    for (const exits of Object.values(g.exits))
      for (const edge of Object.values(exits)) {
        if (edge.to === key) edge.to = null;
        if (edge.byPath && Object.values(edge.byPath).includes(key)) {
          edge.byPath = Object.fromEntries(
            Object.entries(edge.byPath).map(([k, v]) => [
              k,
              v === key ? "" : v,
            ]),
          );
        }
      }
    const next = commit(
      g,
      all.filter((s) => keyOf(s) !== key),
      fields,
      patch,
    );
    setUndo({ before: version, after: next });
    select(null);
  }
  function editStep(patch: Partial<FormStep>) {
    if (step)
      commit(
        graph,
        all.map((s) => (s === step ? { ...s, ...patch } : s)),
      );
  }
  function editField(updated: CustomFieldDefinition) {
    if (!step) return;
    const exits = Object.fromEntries(
      ports(step, updated).map((p) => [
        p.id,
        graph.exits[keyOf(step)]?.[p.id] ?? { to: null },
      ]),
    );
    commit(
      { ...graph, exits: { ...graph.exits, [keyOf(step)]: exits } },
      all,
      fields.map((f) => (f.id === updated.id ? updated : f)),
    );
  }
  const nodes: CanvasNode[] = all.map((s) => {
    const f = fields.find((a) => a.id === s.question.fieldDefinitionId),
      id = keyOf(s);
    return {
      id,
      point: point(id),
      kind: nameOf(f?.type),
      title: s.question.label,
      tone: [
        "single_select",
        "image_choice",
        "boolean",
        "multi_select",
      ].includes(f?.type ?? "")
        ? "#f5bb69"
        : "#bbb3ff",
      rows: ports(s, f).map((p) => {
        const edge = graph.exits[id]?.[p.id];
        const targets = [edge?.to, ...Object.values(edge?.byPath ?? {})]
          .filter((v): v is string => !!v)
          .map((v) => (v === END && hasContact && !atStart ? CONTACT : v));
        return {
          ...p,
          editable:
            ["image_choice", "single_select"].includes(f?.type ?? "") &&
            p.id !== "skip",
          targets: [...new Set(targets)],
        };
      }),
    };
  });
  if (hasContact)
    nodes.push({
      id: CONTACT,
      point: point(CONTACT),
      kind: "Cadastro do lead",
      title: Object.values(settings.contacts)
        .filter((c) => c.enabled)
        .map((c) => c.label)
        .join(" · "),
      tone: "#81d8ca",
      rows: [
        {
          id: "next",
          label: atStart ? "Antes das perguntas" : "Depois das perguntas",
          targets: atStart
            ? graph.start
              ? [graph.start]
              : []
            : graph.conclusion
              ? [END]
              : [],
          fixed: true,
        },
      ],
    });
  if (graph.conclusion)
    nodes.push({
      id: END,
      point: point(END),
      kind: "Conclusão",
      title: version.successMessage,
      tone: "#9bd9b7",
      rows: [],
    });
  const selectedPort = selection?.port,
    selectedEdge =
      step && selectedPort ? graph.exits[keyOf(step)]?.[selectedPort] : null;
  const filtered = blocks.filter((b) =>
    normalize(b.name + " " + b.detail).includes(normalize(query)),
  );
  return (
    <section className={css.studio}>
      <aside className={css.library}>
        <h3>Adicionar ao fluxo</h3>
        <label className={css.search}>
          <Search size={16} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar bloco"
            aria-label="Buscar bloco"
          />
        </label>
        {[
          "Etapas do formulário",
          "Perguntas de escolha",
          "Respostas abertas",
        ].map((group) => {
          const items = filtered.filter((b) => b.group === group);
          return (
            items.length > 0 && (
              <details open key={group}>
                <summary>{group}</summary>
                {items.map((b) => (
                  <button
                    key={b.type}
                    className={css.block}
                    draggable={!disabled}
                    disabled={disabled}
                    onDragStart={(e) =>
                      e.dataTransfer.setData(
                        "application/atendhub-block",
                        b.type,
                      )
                    }
                    onClick={() => add(b.type)}
                  >
                    <b.icon size={18} />
                    <span>
                      <b>{b.name}</b>
                      <small>{b.detail}</small>
                    </span>
                  </button>
                ))}
              </details>
            )
          );
        })}
        {!filtered.length && <p>Nenhum bloco encontrado.</p>}
        {fields.some(
          (f) => !all.some((s) => s.question.fieldDefinitionId === f.id),
        ) && (
          <label>
            Reutilizar campo
            <select value={reuse} onChange={(e) => setReuse(e.target.value)}>
              <option value="">Selecione um campo</option>
              {fields
                .filter(
                  (f) =>
                    !all.some((s) => s.question.fieldDefinitionId === f.id),
                )
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
            </select>
            <button
              disabled={!reuse || disabled}
              onClick={() => {
                const f = fields.find((f) => f.id === reuse);
                if (f) {
                  newQuestion(f.type, { x: 35, y: 250 }, undefined, f);
                  setReuse("");
                }
              }}
            >
              Adicionar campo
            </button>
          </label>
        )}
      </aside>
      <div className={css.workspace}>
        <div className={css.toolbar + " editor-command-bar"}>
          <button
            onClick={() => toggleIssues(!showIssues)}
            aria-expanded={showIssues}
          >
            {issues.length} pendência{issues.length === 1 ? "" : "s"}
          </button>
          {undo && undo.after === version && (
            <button
              disabled={disabled}
              onClick={() => {
                change(undo.before, fields);
                setUndo(null);
              }}
            >
              Desfazer exclusão
            </button>
          )}
          {commands}
        </div>
        {showIssues && (
          <div className={css.issues}>
            {issues.length ? (
              <ul>
                {issues.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            ) : (
              "Todas as saídas estão conectadas."
            )}
          </div>
        )}
        <FlowCanvas
          onTitle={(key, title) => {
            if (key === END) {
              commit(graph, all, fields, { successMessage: title });
              return;
            }
            commit(
              graph,
              all.map((s) =>
                keyOf(s) === key
                  ? { ...s, title, question: { ...s.question, label: title } }
                  : s,
              ),
            );
          }}
          onLabel={(key, port, label) => {
            const fid = lookup(key)?.question.fieldDefinitionId;
            commit(
              graph,
              all,
              fields.map((f) =>
                f.id === fid
                  ? {
                      ...f,
                      options: f.options.map((o) =>
                        "option/" + o.id === port ? { ...o, label } : o,
                      ),
                    }
                  : f,
              ),
            );
          }}
          nodes={nodes}
          disabled={disabled}
          onMove={place}
          onAdd={add}
          onEdit={(key, port) =>
            key === CONTACT ? contacts() : select({ key, port })
          }
          onConnect={setEdge}
          onDuplicate={(key) => {
            const s = lookup(key),
              f = fields.find((f) => f.id === s?.question.fieldDefinitionId);
            if (s && f)
              newQuestion(
                f.type,
                {
                  x: point(key).x + 32,
                  y: point(key).y + 145 + ports(s, f).length * 32,
                },
                s,
              );
          }}
          onDelete={remove}
        />
        <small className={css.hint} role="status">
          {message ||
            "Arraste os cartões para organizar ou arraste o fundo para mover o mapa."}
        </small>
      </div>
      <dialog
        ref={dialog}
        className={css.dialog}
        onCancel={() => select(null)}
        onClose={() => select(null)}
      >
        <div className={css.dialogHead}>
          <b>
            {selection?.key === END
              ? "Conclusão"
              : selectedPort
                ? "Configurar saída"
                : "Configurar pergunta"}
          </b>
          <button onClick={() => select(null)}>Fechar</button>
        </div>
        {selection?.key === END ? (
          <>
          <label>
            Mensagem de conclusão
            <textarea
              value={version.successMessage}
              onChange={(e) =>
                commit(graph, all, fields, { successMessage: e.target.value })
              }
            />
          </label>
          <CompletionMaterial version={version} change={patch => commit(graph, all, fields, patch)} disabled={disabled} />
          </>
        ) : (
          step &&
          field &&
          (selectedPort ? (
            <>
              <h3>
                {ports(step, field).find((p) => p.id === selectedPort)?.label}
              </h3>
              <label>
                Destino
                <select
                  value={
                    selectedEdge?.byPath ? "@legacy" : (selectedEdge?.to ?? "")
                  }
                  onChange={(e) =>
                    setEdge(keyOf(step), selectedPort, e.target.value || null)
                  }
                >
                  <option value="">Sem conexão</option>
                  {selectedEdge?.byPath && (
                    <option value="@legacy">Conforme o caminho anterior</option>
                  )}
                  {all
                    .filter((s) => s !== step)
                    .map((s) => (
                      <option key={s.id} value={keyOf(s)}>
                        {s.question.label}
                      </option>
                    ))}
                  {graph.conclusion && <option value={END}>Conclusão</option>}
                </select>
              </label>
              <label>
                Evento Meta desta resposta
                <input
                  value={selectedEdge?.event ?? ""}
                  maxLength={40}
                  onChange={(e) =>
                    setEdge(
                      keyOf(step),
                      selectedPort,
                      selectedEdge?.to ?? null,
                      e.target.value,
                    )
                  }
                />
              </label>
            </>
          ) : (
            <>
              <label>
                Pergunta
                <input
                  value={step.question.label}
                  onChange={(e) =>
                    editStep({
                      title: e.target.value,
                      question: { ...step.question, label: e.target.value },
                    })
                  }
                />
              </label>
              <QuestionOptions field={field} onSave={editField} />
              <label>
                Texto de apoio
                <textarea
                  value={step.description}
                  onChange={(e) => editStep({ description: e.target.value })}
                />
              </label>
              <label>
                Texto do botão
                <input
                  value={step.buttonLabel}
                  onChange={(e) => editStep({ buttonLabel: e.target.value })}
                />
              </label>
              <label>
                Evento ao avançar
                <input
                  value={step.metaEvent ?? ""}
                  onChange={(e) => editStep({ metaEvent: e.target.value })}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={step.question.required}
                  onChange={(e) =>
                    editStep({
                      question: {
                        ...step.question,
                        required: e.target.checked,
                      },
                    })
                  }
                />{" "}
                Obrigatória
              </label>
              <button
                disabled={graph.start === keyOf(step)}
                onClick={() => commit({ ...graph, start: keyOf(step) })}
              >
                {graph.start === keyOf(step)
                  ? "Pergunta inicial"
                  : "Usar como pergunta inicial"}
              </button>
            </>
          ))
        )}
      </dialog>
    </section>
  );
}
