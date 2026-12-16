import { access, fail, type Context } from "@/features/onboarding/access";
import { integrationAdmin } from "@/features/whatsapp/server";
import { fontBucket, knownFont } from "@/features/landing-pages/fonts";
const limit = 4 * 1024 * 1024;
const types = {
  woff2: ["wOF2", "font/woff2"],
  woff: ["wOFF", "font/woff"],
  otf: ["OTTO", "font/otf"],
  ttf: ["\x00\x01\x00\x00", "font/ttf"],
} as const;
async function route(request: Request, context: Context) {
  const session = await access(context);
  if (session.denied) return session.denied;
  const storage = integrationAdmin().storage.from(fontBucket);
  if (request.method === "GET") {
    const keys: string[] = [];
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await storage.list(session.clientId, {
        limit: 100,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      if (error)
        return fail("Não foi possível carregar as fontes do cliente.", 503);
      keys.push(
        ...data.map((f) => session.clientId + "/" + f.name).filter(knownFont),
      );
      if (data.length < 100) break;
    }
    return Response.json(keys, {
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  if (Number(request.headers.get("content-length")) > limit + 65536)
    return fail("O arquivo deve ter até 4 MB.", 413);
  const file = (await request.formData().catch(() => null))?.get("font");
  if (!(file instanceof File) || file.size < 12 || file.size > limit)
    return fail("Selecione uma fonte de até 4 MB.", 400);
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!Object.hasOwn(types, ext))
    return fail("Use WOFF2, WOFF, TTF ou OTF.", 400);
  const [signature, contentType] = types[ext as keyof typeof types];
  const magic = String.fromCharCode(
    ...new Uint8Array(await file.slice(0, 4).arrayBuffer()),
  );
  if (magic !== signature)
    return fail("O conteúdo não corresponde ao formato da fonte.", 400);
  const label =
    file.name
      .replace(/\.[^.]+$/, "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .slice(0, 65) || "Fonte";
  const key =
    session.clientId + "/" + crypto.randomUUID() + "_" + label + "." + ext;
  const { error } = await storage.upload(key, file, {
    contentType,
    cacheControl: "31536000",
  });
  return error
    ? fail("Falha ao guardar a fonte no Storage.", 503)
    : Response.json({ key });
}
export { route as GET, route as POST };
