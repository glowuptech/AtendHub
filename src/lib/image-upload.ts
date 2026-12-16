export const imageUploadLimit = 4 * 1024 * 1024;

export async function imageExtension(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const at = (offset: number, expected: number[]) =>
    expected.every((value, i) => bytes[offset + i] === value);
  if (file.type === "image/png" && at(0, [137, 80, 78, 71, 13, 10, 26, 10]))
    return "png";
  if (file.type === "image/jpeg" && at(0, [255, 216, 255])) return "jpg";
  if (
    file.type === "image/webp" &&
    at(0, [82, 73, 70, 70]) &&
    at(8, [87, 69, 66, 80])
  )
    return "webp";
  return null;
}
