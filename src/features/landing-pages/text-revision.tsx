import { useState } from "react";
import { LoaderCircle, Sparkles } from "lucide-react";
import styles from "./page.module.css";

export function TextRevision({
  clientId,
  text,
  elementType,
  apply,
}: {
  clientId: string;
  text: string;
  elementType: string;
  apply: (text: string) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [suggestion, setSuggestion] = useState<{
    original: string;
    revised: string;
    elementType: string;
  }>();
  async function revise() {
    setLoading(true);
    setError("");
    setSuggestion(undefined);
    try {
      const response = await fetch(
        "/api/clients/" + clientId + "/landing-text-revision",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ elementType, text }),
        },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok || typeof body?.text !== "string")
        throw new Error(body?.error ?? "Não foi possível revisar o texto.");
      setSuggestion({ original: text, revised: body.text, elementType });
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Não foi possível revisar o texto.",
      );
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className={styles.revision}>
      <button type="button" disabled={loading || !text.trim()} onClick={revise}>
        {loading ? (
          <LoaderCircle
            className={styles.revisionSpinner}
            size={15}
            aria-hidden="true"
          />
        ) : (
          <Sparkles size={15} aria-hidden="true" />
        )}
        {loading ? "Revisando com IA…" : "Editar com IA"}
      </button>
      {loading && (
        <span className="sr-only" role="status">
          Revisão em andamento
        </span>
      )}
      {error && <p role="alert">{error}</p>}
      {suggestion && (
        <div className={styles.revisionResult}>
          <strong>Sugestão da IA</strong>
          <p>{suggestion.revised}</p>
          {suggestion.original === text &&
          suggestion.elementType === elementType ? (
            <button
              type="button"
              onClick={() => {
                apply(suggestion.revised);
                setSuggestion(undefined);
              }}
            >
              Aplicar sugestão
            </button>
          ) : (
            <small>
              O texto mudou. Gere uma nova revisão para esta versão.
            </small>
          )}
          <button type="button" onClick={() => setSuggestion(undefined)}>
            Descartar sugestão
          </button>
        </div>
      )}
    </div>
  );
}
