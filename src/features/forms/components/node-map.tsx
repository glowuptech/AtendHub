"use client";
import { useState, type CSSProperties } from "react";
import type { CustomFieldDefinition, FormVersion } from "@/domain/schemas";
import { commonQuestion, validateRouting } from "../services/routing";
import {
  connectPorts,
  moveRouterFirst,
  type Port,
} from "../services/node-routing";
import css from "./node-map.module.css";

export function NodeMap({
  version,
  fields,
  onChange,
}: {
  version: FormVersion;
  fields: CustomFieldDefinition[];
  onChange: (v: FormVersion, f: CustomFieldDefinition[]) => void;
}) {
  const [source, setSource] = useState<Port | null>(null),
    [message, setMessage] = useState("");
  const router = version.steps.find((s) => s.question.definesPath);
  const field = fields.find((f) => f.id === router?.question.fieldDefinitionId);
  const opts = router ? (field?.options ?? []) : [];
  const questions = version.steps.filter((s) => s !== router);
  const paths = version.paths;
  const alerts = new Set<string>();
  try {
    validateRouting(version, fields);
  } catch (e) {
    if (e instanceof Error) alerts.add(e.message);
  }
  for (const o of opts)
    if (!paths.some((p) => p.id === o.pathId))
      alerts.add(`“${o.label}” precisa de um caminho de destino.`);
  for (const s of questions) {
    if (
      !commonQuestion(s.question) &&
      !s.question.pathIds.some((id) => paths.some((p) => p.id === id))
    )
      alerts.add(
        `“${s.question.label}” não aparece em nenhum caminho. Conecte um caminho ou marque a pergunta para todos.`,
      );
    if (
      router &&
      !commonQuestion(s.question) &&
      version.steps.indexOf(s) < version.steps.indexOf(router)
    )
      alerts.add(
        `“${s.question.label}” está antes de “${router.question.label}”.`,
      );
  }
  for (const p of paths)
    if (!opts.some((o) => o.pathId === p.id))
      alerts.add(`Nenhuma resposta leva a “${p.name}”.`);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const port = (kind: Port["kind"], id: string): Port => ({ kind, id });
  function connect(to: Port, from = source) {
    if (!from) return;
    try {
      onChange(...connectPorts(version, fields, from, to));
      setMessage("Conexão aplicada ao rascunho.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Conexão inválida.");
    }
    setSource(null);
    setDrag(null);
  }
  const pos = (left: number, top: number): CSSProperties => ({ left, top });
  const line = (key: string, x: number, y: number, xx: number, yy: number) => (
    <path
      key={key}
      d={`M ${x} ${y} C ${x + 52} ${y}, ${xx - 52} ${yy}, ${xx} ${yy}`}
    />
  );
  function output(p: Port, label: string) {
    return (
      <button
        type="button"
        aria-label={label}
        aria-pressed={source?.kind === p.kind && source.id === p.id}
        className={css.output}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setSource(p);
          setMessage("Escolha o destino da conexão.");
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const rect = e.currentTarget
            .closest("section")!
            .getBoundingClientRect();
          setDrag({ x: e.clientX - rect.left, y: e.clientY - rect.top });
        }}
        onPointerCancel={() => {
          setDrag(null);
          setSource(null);
        }}
        onPointerUp={(e) => {
          const node = document
            .elementFromPoint(e.clientX, e.clientY)
            ?.closest<HTMLElement>("[data-kind]");
          if (node && !node.contains(e.currentTarget))
            connect(
              port(node.dataset.kind as Port["kind"], node.dataset.id!),
              p,
            );
          setDrag(null);
        }}
        onClick={(e) => {
          if (e.detail === 0) {
            setSource(p);
            setMessage("Escolha o destino da conexão.");
          }
        }}
      />
    );
  }
  function input(p: Port, label: string) {
    return (
      <button
        type="button"
        className={css.input}
        aria-label={label}
        onClick={() => connect(p)}
      />
    );
  }
  const startX = source?.kind === "option" ? 230 : 502;
  const startY =
    source?.kind === "option"
      ? 110 + opts.findIndex((o) => o.id === source.id) * 76
      : 110 + paths.findIndex((p) => p.id === source?.id) * 76;
  return (
    <div className={css.wrapper}>
      <h3>Mapa de caminhos</h3>
      <p>
        Arraste a bolinha de uma resposta até um caminho ou uma pergunta. Você
        também pode clicar na saída e depois na entrada. Conectar uma pergunta
        comum torna sua exibição específica para o caminho escolhido.
      </p>
      {alerts.size > 0 && (
        <aside className={css.warning}>
          <strong>Revise o fluxo</strong>
          <ul>
            {[...alerts].map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
          {moveRouterFirst(version) !== version && (
            <button
              type="button"
              onClick={() => onChange(moveRouterFirst(version), fields)}
            >
              Mover a escolha para antes da primeira pergunta específica
            </button>
          )}
        </aside>
      )}
      <div
        className={css.scroll}
        tabIndex={0}
        aria-label="Mapa visual das perguntas"
      >
        <section
          className={css.canvas}
          style={{
            height:
              Math.max(2, opts.length, paths.length, questions.length) * 76 +
              88,
          }}
        >
          <svg aria-hidden="true">
            {opts.map((o, i) => {
              const j = paths.findIndex((p) => p.id === o.pathId);
              return j >= 0 && line(o.id, 230, 110 + i * 76, 302, 110 + j * 76);
            })}
            {questions.flatMap((q, i) =>
              q.question.pathIds.map((id) => {
                const j = paths.findIndex((p) => p.id === id);
                return (
                  j >= 0 &&
                  line(q.id + id, 502, 110 + j * 76, 576, 110 + i * 76)
                );
              }),
            )}
            {source && drag && line("drag", startX, startY, drag.x, drag.y)}
          </svg>
          <header style={pos(30, 10)}>
            {router?.question.label ?? "Fluxo linear"}
          </header>
          <header style={pos(302, 10)}>Caminhos</header>
          <header style={pos(576, 10)}>Perguntas na ordem do formulário</header>
          {opts.map((o, i) => (
            <div className={css.node} style={pos(30, 80 + i * 76)} key={o.id}>
              <span title={o.label}>{o.label}</span>
              {output(port("option", o.id), "Conectar resposta " + o.label)}
            </div>
          ))}
          {paths.map((p, i) => (
            <div
              className={css.node}
              style={pos(302, 80 + i * 76)}
              data-kind="path"
              data-id={p.id}
              key={p.id}
            >
              {input(port("path", p.id), "Destino " + p.name)}
              <span title={p.name}>
                {p.letter} · {p.name}
              </span>
              {output(port("path", p.id), "Conectar caminho " + p.name)}
            </div>
          ))}
          {questions.map((q, i) => (
            <div
              className={css.node}
              style={pos(576, 80 + i * 76)}
              data-kind="question"
              data-id={q.id}
              key={q.id}
            >
              {router &&
                input(port("question", q.id), "Destino " + q.question.label)}
              <small>
                {version.steps.indexOf(q) + 1} ·{" "}
                {commonQuestion(q.question)
                  ? "Todos os caminhos"
                  : q.question.pathIds.length
                    ? "Específica"
                    : "Sem conexão"}
              </small>
              <span title={q.question.label}>{q.question.label}</span>
            </div>
          ))}
        </section>
      </div>
      <p role="status">{message}</p>
    </div>
  );
}
