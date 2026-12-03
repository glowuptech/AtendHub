"use client";
import { useState } from "react";
import useSWR from "swr";
import type { FormVersion } from "@/domain/schemas";
type Metrics = {
  qualifiedViews: number;
  inProgress: number;
  incomplete: number;
  completed: number;
};
async function fetchInsights(url: string): Promise<Metrics> {
  const response = await fetch(url);
  if (!response.ok) throw Error("Não foi possível carregar os indicadores.");
  return response.json();
}
export function FormInsights({
  id,
  versions,
}: {
  id: string;
  versions: FormVersion[];
}) {
  const [version, selectVersion] = useState("");
  const { data, error, mutate } = useSWR(
    "/api/forms/" +
      encodeURIComponent(id) +
      "/insights?version=" +
      encodeURIComponent(version),
    fetchInsights,
  );
  return (
    <section className="card">
      <h3>Insights do formulário</h3>
      <label>
        Versão do formulário
        <select value={version} onChange={(e) => selectVersion(e.target.value)}>
          <option value="">Todas as versões</option>
          {versions
            .filter((v) => v.state === "snapshot")
            .map((v) => (
              <option key={v.id} value={v.id}>
                Versão {v.number}
              </option>
            ))}
        </select>
      </label>
      {error ? (
        <p role="alert">
          Não foi possível carregar os indicadores.{" "}
          <button onClick={() => void mutate()}>Tentar novamente</button>
        </p>
      ) : !data ? (
        <p role="status">Carregando indicadores…</p>
      ) : (
        <div className="metrics">
          {Object.entries({
            qualifiedViews: "Visualizações qualificadas",
            inProgress: "Cadastros em andamento",
            incomplete: "Cadastros incompletos",
            completed: "Cadastros concluídos",
          }).map(([key, label]) => (
            <div key={key}>
              <small>{label}</small>
              <strong className="metric-value">
                {data[key as keyof Metrics]}
              </strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
