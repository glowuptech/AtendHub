export const profileFonts = ["system", "Arial", "Verdana", "Georgia", "Trebuchet MS", "Palatino"] as const;

export function profileFontFamily(font: (typeof profileFonts)[number]) {
  if (font === "system") return "ui-sans-serif, system-ui, sans-serif";
  const fallback = font === "Georgia" || font === "Palatino" ? "serif" : "sans-serif";
  return `"${font}", ${fallback}`;
}
