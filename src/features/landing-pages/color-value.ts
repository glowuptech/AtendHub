export const landingColorPattern = /^#[a-f0-9]{6}(?:[a-f0-9]{2})?$/i;

export type PickerColor = {
  hue: number;
  saturation: number;
  brightness: number;
  alpha: number;
};

export function readPickerColor(hex: string): PickerColor {
  const channels = [1, 3, 5].map(
    (index) => parseInt(hex.slice(index, index + 2), 16) / 255,
  );
  const [red, green, blue] = channels;
  const brightness = Math.max(...channels);
  const delta = brightness - Math.min(...channels);
  const hue = !delta
    ? 0
    : brightness === red
      ? (green - blue) / delta
      : brightness === green
        ? (blue - red) / delta + 2
        : (red - green) / delta + 4;
  return {
    hue: (hue * 60 + 360) % 360,
    saturation: brightness ? delta / brightness : 0,
    brightness,
    alpha: hex.length === 9 ? parseInt(hex.slice(7), 16) / 255 : 1,
  };
}

export function pickerHex({ hue, saturation, brightness, alpha }: PickerColor) {
  const channel = (offset: number) => {
    const phase = (offset + hue / 60) % 6;
    return (
      brightness -
      brightness * saturation * Math.max(0, Math.min(phase, 4 - phase, 1))
    );
  };
  const byte = (value: number) =>
    Math.round(value * 255)
      .toString(16)
      .padStart(2, "0");
  return (
    "#" +
    [channel(5), channel(3), channel(1)].map(byte).join("") +
    (byte(alpha) === "ff" ? "" : byte(alpha))
  );
}
