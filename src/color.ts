export const raid: Record<string, number[]> = {
  "Деревянная дверь": [1, 1, 2, 19],
  "Железная дверь": [2, 1, 4, 63],
  "Гаражная дверь": [3, 2, 9, 150],
  "Бронированная дверь": [5, 3, 15, 250],
  "Каменная стена": [4, 2, 10, 185],
  "Металлическая стена": [8, 4, 23, 400],
  "Бронированная стена": [15, 8, 46, 799],
  "Люк с лестницей": [2, 1, 4, 63],
};
export function filter(
  canvas: HTMLCanvasElement,
  original: ImageData,
  params: Record<string, number>,
) {
  const ctx = canvas.getContext("2d")!,
    val = (key: string) => params[key];
  const source = original.data;
  canvas.width = original.width;
  canvas.height = original.height;
  const frame = ctx.createImageData(canvas.width, canvas.height);
  frame.data.set(source);
  const edge = Math.round(canvas.width * (+val("divider") / 100));
  const sat = +val("saturation") / 100,
    vib = +val("vivid") / 100,
    contrast = +val("contrast") / 100,
    light = +val("light") * 2.55;
  for (let y = 0; y < canvas.height; y++)
    for (let x = edge; x < canvas.width; x++) {
      const j = 4 * (y * canvas.width + x),
        r = source[j],
        g = source[j + 1],
        b = source[j + 2];
      const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const factor =
        sat * (1 + vib * (1 - (Math.max(r, g, b) - Math.min(r, g, b)) / 255));
      for (let i = 0; i < 3; i++)
        frame.data[j + i] =
          ((source[j + i] - gray) * factor + gray - 127.5) * contrast +
          127.5 +
          light;
    }
  ctx.putImageData(frame, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.fillRect(edge, 0, 2, canvas.height);
}
