"use client";
import useSWR from "swr";
import { useState } from "react";
export function PortalAccessSettings({ clientId }: { clientId: string }) {
  const url = "/api/clients/" + clientId + "/portal-access";
  const { data, error, mutate } = useSWR<string[]>(
    url,
    async (path: string) => {
      const r = await fetch(path);
      if (!r.ok) throw Error("Falha ao carregar acessos.");
      return r.json();
    },
  );
  const [email, setEmail] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  async function update(method: string, value: string) {
    setBusy(true);
    setNotice("");
    try {
      const r = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: value }),
      });
      if (!r.ok) throw Error((await r.json()).error);
      await mutate();
      if (method === "POST") setEmail("");
      setNotice(
        method === "POST"
          ? "Acesso liberado. A pessoa pode solicitar o link de entrada no portal."
          : "Acesso revogado.",
      );
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Falha ao salvar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h3>Acesso ao portal da clínica</h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void update("POST", email);
        }}
      >
        <label>
          E-mail da médica ou secretária
          <input
            value={email}
            type="email"
            required
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <button disabled={busy}>Liberar acesso</button>
      </form>
      {error && <p role="alert">{error.message}</p>}
      {data?.map((item) => (
        <p key={item}>
          {item}{" "}
          <button
            disabled={busy}
            onClick={() => {
              if (window.confirm("Revogar o acesso de " + item + "?"))
                void update("DELETE", item);
            }}
          >
            Revogar
          </button>
        </p>
      ))}
      <p role="status">{notice}</p>
    </section>
  );
}
