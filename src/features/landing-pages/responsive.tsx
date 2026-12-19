import type { CSSProperties } from "react";
import { Smartphone } from "lucide-react";
import type { Block, Section, PageData } from "./model";
import styles from "./page.module.css";

type Keys =
  | keyof NonNullable<Block["design"]>
  | keyof NonNullable<Section["mobileStyle"]>
  | keyof NonNullable<PageData["mobileTheme"]>;
const labels: Record<Keys, string> = {
  backdrop: "Plano de fundo",
  hoverBackdrop: "Fundo ao passar o mouse",
  imageDisplay: "Enquadramento da imagem",
  font: "Fonte",
  elementGap: "Espaço entre elementos",
  columnGap: "Espaço entre colunas",
  buttonGap: "Espaçamento do ícone",
  buttonBorder: "Tipo de borda do botão",
  buttonBorderWidth: "Espessura da borda",
  buttonRadius: "Cantos do botão",
  buttonGradient: "Degradê do botão",
  hoverGradient: "Degradê ao passar o mouse",
  buttonShadow: "Sombra do botão",
  hoverShadow: "Sombra ao passar o mouse",
  hoverBorderColor: "Borda ao passar o mouse",
  hoverInk: "Cor do texto ao passar o mouse",
  hoverFill: "Fundo ao passar o mouse",
  shadowX: "Deslocamento horizontal",
  shadowY: "Deslocamento vertical",
  wordSpacing: "Espaçamento entre palavras",
  textTransform: "Transformação",
  fontStyle: "Estilo da fonte",
  textDecoration: "Decoração",
  shadowColor: "Cor da sombra",
  shadowBlur: "Desfoque da sombra",
  reviewText: "Estilo do depoimento",
  reviewName: "Estilo do nome",
  reviewTitle: "Estilo do título",
  avatarSize: "Tamanho da foto",
  avatarRadius: "Raio da foto",
  avatarBorder: "Borda da foto",
  avatarColor: "Cor da borda da foto",
  avatarPosition: "Posição da foto",
  starColor: "Cor das estrelas",
  borderColor: "Cor da borda do cartão",

  size: "Tamanho",
  letterSpacing: "Espaçamento entre letras",
  lineHeight: "Espaçamento entre linhas",
  ink: "Cor do texto",
  fill: "Fundo",
  textAlign: "Alinhamento do texto",
  buttonPosition: "Posição do botão",
  buttonWidth: "Largura do botão",
  padding: "Espaçamento interno",
  margin: "Margem",
  radius: "Raio dos cantos",
  weight: "Peso da fonte",
  layout: "Divisão",
  background: "Cor de fundo",
  color: "Cor do texto",
  width: "Largura",
  photo: "Imagem de fundo",
  shade: "Escurecimento",
  align: "Alinhamento",
  reverseMobile: "Ordem das colunas",
  accent: "Cor dos botões",
};
export function deviceMark(mobile: boolean, custom: unknown) {
  if (!mobile && custom === undefined) return null;
  return (
    <span
      aria-hidden="true"
      className={styles.deviceMark}
      title={
        custom === undefined
          ? "Celular · herdado do desktop"
          : "Personalizado no celular"
      }
    >
      <Smartphone size={13} />
    </span>
  );
}
export function DeviceSettings<K extends Keys>({
  mobile,
  values,
  reset,
}: {
  mobile: boolean;
  values?: Partial<Record<K, unknown>>;
  reset: (key: K) => void;
}) {
  const keys = (Object.keys(values ?? {}) as K[]).filter(
    (k) => values?.[k] !== undefined,
  );
  if (!mobile && !keys.length) return null;
  return (
    <div className={styles.deviceSettings}>
      <strong>
        <Smartphone size={15} />
        {mobile ? "Estilo no celular" : "Ajustes exclusivos do celular"}
      </strong>
      {mobile && <small>Os ajustes sem personalização seguem o desktop.</small>}
      {keys.map((k) => (
        <div key={k}>
          <span>{labels[k]}</span>
          {mobile && (
            <button
              type="button"
              aria-label={"Herdar do desktop: " + labels[k]}
              onClick={() => reset(k)}
            >
              Herdar
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

// The generated CSS contains only property names and internal selectors. Values
// (including uploaded image URLs) are serialized by React as inline variables.
export function responsiveStyles(
  key: string,
  base: CSSProperties,
  phone: CSSProperties,
  rules: string[],
) {
  const style = { ...base } as Record<string, unknown>;
  const declarations: string[] = [];
  for (const [prop, value] of Object.entries(phone)) {
    if (value === undefined || value === style[prop]) continue;
    const cssName = prop.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
    const variable = "--lp-override-" + cssName;
    style[variable] =
      typeof value === "number" &&
      !["fontWeight", "lineHeight", "order"].includes(prop)
        ? value + "px"
        : value;
    declarations.push(cssName + ":var(" + variable + ")!important");
  }
  if (declarations.length)
    rules.push(
      '[data-responsive="' + key + '"]{' + declarations.join(";") + "}",
    );
  return {
    style: style as CSSProperties,
    "data-responsive": declarations.length ? key : undefined,
  };
}
