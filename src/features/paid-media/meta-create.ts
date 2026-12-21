import "server-only";
import { z } from "zod";
import { MetaError, type MetaAccess } from "./meta";
import { identifiers } from "./model";

const graphResult = z.object({ id: identifiers.entity });
const graphError = z.object({
  error: z.object({ code: z.number(), error_subcode: z.number().optional() }),
});

export class MetaCreateError extends MetaError {
  constructor(
    message: string,
    status: number,
    readonly rejected: boolean,
  ) {
    super(message, status);
  }
}

export async function createPausedMetaObject(
  access: MetaAccess,
  account: string,
  edge: "campaigns" | "adsets" | "ads",
  fields: Record<string, string>,
  signal: AbortSignal,
) {
  const response = await fetch(
    `https://graph.facebook.com/${access.version}/${account}/${edge}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${access.token}` },
      body: new URLSearchParams({ ...fields, status: "PAUSED" }),
      cache: "no-store",
      redirect: "error",
      signal,
    },
  ).catch(() => null);
  const body: unknown = response
    ? await response.json().catch(() => null)
    : null;
  const result = graphResult.safeParse(body);
  if (response?.ok && result.success) return result.data.id;

  const failure = graphError.safeParse(body);
  const code = failure.data?.error.code;
  const subcode = failure.data?.error.error_subcode;
  const detail = code
    ? ` (código Meta ${code}${subcode ? `/${subcode}` : ""})`
    : "";
  const rejected = Boolean(
    response &&
    response.status >= 400 &&
    response.status < 500 &&
    code &&
    [10, 100, 190, 200, 294].includes(code),
  );
  if (rejected) {
    if (code === 190)
      throw new MetaCreateError(
        "A credencial da Meta foi recusada. Atualize a conexão." + detail,
        403,
        true,
      );
    if (code !== 100)
      throw new MetaCreateError(
        "A Meta negou a criação. Confira a permissão ads_management e o acesso à conta." +
          detail,
        403,
        true,
      );
    throw new MetaCreateError(
      "A Meta rejeitou os campos enviados. Revise a configuração no Gerenciador de Anúncios." +
        detail,
      422,
      true,
    );
  }
  throw new MetaCreateError(
    "A Meta não confirmou a criação. Confira o Gerenciador de Anúncios antes de repetir.",
    502,
    false,
  );
}
