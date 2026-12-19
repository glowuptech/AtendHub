import { positions, type ImageDisplay } from "./background-model";
import { NumericStyle } from "./inspector-controls";

export function ImageDisplayControls({
  value = {},
  change,
  element = false,
}: {
  value?: ImageDisplay;
  change: (patch: ImageDisplay) => void;
  element?: boolean;
}) {
  return (
    <>
      <label>
        Resolução de exibição
        <select
          value={value.resolution ?? "original"}
          onChange={(event) =>
            change({
              resolution: event.target.value as ImageDisplay["resolution"],
            })
          }
        >
          <option value="original">Original</option>
          {["320", "640", "960", "1280", "1920"].map((size) => (
            <option key={size} value={size}>
              {size} px
            </option>
          ))}
        </select>
      </label>
      {element && (
        <label>
          Proporção
          <select
            value={value.ratio ?? "auto"}
            onChange={(event) =>
              change({ ratio: event.target.value as ImageDisplay["ratio"] })
            }
          >
            <option value="auto">Original</option>
            <option value="1 / 1">Quadrada (1:1)</option>
            <option value="4 / 3">4:3</option>
            <option value="16 / 9">16:9</option>
            <option value="9 / 16">9:16</option>
          </select>
        </label>
      )}
      <label>
        Posição
        <select
          value={value.position ?? "50% 50%"}
          onChange={(event) =>
            change({ position: event.target.value as ImageDisplay["position"] })
          }
        >
          {Object.entries(positions).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {value.position === "custom" && (
        <>
          <NumericStyle
            label="Eixo horizontal"
            unit="%"
            min={0}
            max={100}
            fallback={50}
            value={value.x}
            change={(x) => change({ x })}
          />
          <NumericStyle
            label="Eixo vertical"
            unit="%"
            min={0}
            max={100}
            fallback={50}
            value={value.y}
            change={(y) => change({ y })}
          />
        </>
      )}
      <label>
        Repetir
        <select
          value={value.repeat ?? "no-repeat"}
          onChange={(event) =>
            change({ repeat: event.target.value as ImageDisplay["repeat"] })
          }
        >
          <option value="no-repeat">Não repetir</option>
          <option value="repeat">Nos dois eixos</option>
          <option value="repeat-x">Horizontal (X)</option>
          <option value="repeat-y">Vertical (Y)</option>
        </select>
      </label>
      <label>
        Tamanho de exibição
        <select
          value={
            value.fit ??
            (value.repeat && value.repeat !== "no-repeat" ? "auto" : "cover")
          }
          onChange={(event) =>
            change({ fit: event.target.value as ImageDisplay["fit"] })
          }
        >
          <option value="cover">Preencher</option>
          <option value="contain">Encaixar inteira</option>
          <option value="auto">Tamanho original ou resolução escolhida</option>
          <option value="custom">Personalizado</option>
        </select>
      </label>
      {value.fit === "custom" && (
        <NumericStyle
          label="Escala da imagem"
          unit="%"
          min={5}
          max={300}
          fallback={100}
          value={value.scale}
          change={(scale) => change({ scale })}
        />
      )}
      {!element && (
        <label>
          <input
            type="checkbox"
            checked={!!value.fixed}
            onChange={(event) => change({ fixed: event.target.checked })}
          />{" "}
          Fundo fixo durante a rolagem
        </label>
      )}
    </>
  );
}
