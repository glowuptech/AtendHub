import catalog from "./font-catalog.json";

export const fontBucket = "landing-fonts";
export const builtinFonts = Object.keys(catalog);
const uuid = "[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}";
const uploaded = new RegExp(
  "^(" +
    uuid +
    ")/(" +
    uuid +
    ")_([a-zA-Z0-9_-]{1,65})\\.(woff2|woff|ttf|otf)$",
);
export const knownFont = (key: string) =>
  Object.hasOwn(catalog, key) || uploaded.test(key);
export function fontInfo(key: string) {
  const match = uploaded.exec(key);
  if (match)
    return {
      family: "lp-" + match[2],
      label: match[3].replace(/_/g, " "),
      url:
        (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "") +
        "/storage/v1/object/public/" +
        fontBucket +
        "/" +
        key,
      variable: false,
    };
  if (!Object.hasOwn(catalog, key)) return null;
  return {
    family: "lp-" + key,
    label: key,
    url: "/fonts/landing/" + key.toLowerCase().replaceAll(" ", "-") + ".woff2",
    variable: catalog[key as keyof typeof catalog],
  };
}
