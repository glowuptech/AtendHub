import { createHash } from "node:crypto";

export function matchContacts(
  client: string,
  contacts: { email?: string | null; phone?: string | null },
) {
  const em = contacts.email?.trim().toLowerCase();
  let ph = contacts.phone?.replace(/\D/g, "");
  if (ph && /^\d{10,11}$/.test(ph)) ph = "55" + ph;
  const hash = (v: string) => createHash("sha256").update(v).digest("hex");
  const known = ph || em;
  return {
    ...(em && { em: [hash(em)] }),
    ...(ph && { ph: [hash(ph)] }),
    ...(known && { external_id: [hash(client + "|" + known)] }),
  };
}
export function matchCookies(request: Request, click: unknown) {
  const cookies = request.headers.get("cookie") || "";
  const fbp = cookies.match(/(?:^|;\s*)_fbp=(fb\.\d+\.\d+\.\d+)(?:;|$)/)?.[1];
  let fbc = cookies.match(
    /(?:^|;\s*)_fbc=(fb\.\d+\.\d+\.[\w-]{1,500})(?:;|$)/,
  )?.[1];
  if (
    typeof click === "string" &&
    /^fb\.1\.\d{13}\.[\w-]{1,500}$/.test(click) &&
    (!fbc ||
      (click.split(".")[3] !== fbc.split(".")[3] &&
        click.split(".")[2] > fbc.split(".")[2]))
  )
    fbc = click;
  return { fbp, fbc };
}
