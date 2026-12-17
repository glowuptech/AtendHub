import { useId } from "react";

export type UploadImage = (
  file: File,
  apply: (url: string) => void,
) => Promise<void>;

export function ImageField({
  mark,
  label,
  value,
  change,
  upload,
}: {
  mark?: React.ReactNode;
  label: string;
  value?: string;
  change: (url: string) => void;
  upload: UploadImage;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id}>
        {label}
        {mark} · JPG, PNG ou WebP até 4 MB
      </label>
      {value && (
        <img
          src={value}
          alt={"Prévia: " + label}
          style={{ width: "100%", maxHeight: 110, objectFit: "contain" }}
        />
      )}
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (file) void upload(file, change);
        }}
      />
      {value && (
        <button type="button" onClick={() => change("")}>
          Remover imagem
        </button>
      )}
    </div>
  );
}
