export const prints: Record<string, string> = {
  Кристалл:
    "M0 -240L215 -120V120L0 240L-215 120V-120ZM0 -158L-137 -78V78L0 158L137 78V-78ZM-44 -44H44V44H-44Z",
  Молния: "M22 -250L-190 50H-38L-87 247L194 -48H41L100 -250Z",
  Гора: "M-256 170L-44 -208L42 -50L91 -140L255 170ZM-44 -132L-118 6L-59 -15L-3 15L18 -16Z",
  Луна: "M100 -220A240 240 0 1 0 220 124A205 205 0 0 1 100 -220Z",
  Капля:
    "M0 -250Q-345 160 0 232Q345 160 0 -250ZM-58 20Q-132 114 0 153Q-72 97 -58 20Z",
  Ромб: "M0 -253L218 0L0 253L-218 0ZM0 -190L-50 0L0 190L50 0Z",
  Стрела: "M0 -240L218 155L40 66L0 235L-40 66L-218 155Z",
  Пламя:
    "M0 -243Q40 -88 -97 -52L-118 -158Q-280 169 0 237Q272 147 115 -110L85 -75ZM0 0Q122 138 0 188Q-122 138 0 0Z",
  Сердце: "M0 220L-202 13C-341 -145 -97 -288 0 -127C97 -288 341 -145 202 13Z",
  Мишень:
    "M0 -195A195 195 0 1 1 -1 -195ZM0 -148A148 148 0 1 0 -1 -148ZM0 -76A76 76 0 1 1 -1 -76Z",
  Лиса: "M-235 -214L-70 -107H70L235 -214L165 85L0 230L-165 85ZM-154 -7L-46 21L-33 61L-125 33ZM154 -7L46 21L33 61L125 33ZM-38 133H38L0 177Z",
  Клинок:
    "M0 -254L55 -158L30 76H145V114H25V211H50V243H-50V211H-25V114H-145V76H-30L-55 -158Z",
  Корона:
    "M-235 -120L-97 -10L0 -211L97 -10L235 -120L174 117H-174ZM-167 150H167V185H-167Z",
  Ёлка: "M0 -250L-136 -62H-82L-188 46H-119L-234 170H-32V245H32V170H234L119 46H188L82 -62H136Z",
  Звезда:
    "M0 -253L58 -78L241 -78L94 31L149 204L0 98L-149 204L-94 31L-241 -78L-58 -78Z",
  Якорь:
    "M-23 -90A79 79 0 1 1 23 -90V-52H116V-12H23V167Q124 136 148 57L100 60L180 -23L230 84L191 68Q145 210 0 243Q-145 210 -191 68L-230 84L-180 -23L-100 60L-148 57Q-124 136 -23 167V-12H-116V-52H-23ZM0 -207A39 39 0 1 0 1 -207Z",
};
export function palette(g: CanvasRenderingContext2D) {
  const bytes = g.getImageData(0, 0, 640, 640).data,
    counts = new Map<string, number>();
  for (let i = 0; i < bytes.length; i += 28) {
    if (bytes[i + 3] < 45) continue;
    const hex =
      "#" +
      Array.from(bytes.slice(i, i + 3), (v) =>
        (Math.round(v / 17) * 17).toString(16).padStart(2, "0"),
      ).join("");
    counts.set(hex, (counts.get(hex) ?? 0) + 1);
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([c]) => c);
}
export function draw(
  canvas: HTMLCanvasElement,
  image: ImageBitmap | undefined,
  print: string,
  mode: number,
  ink: string,
  params: Record<string, number>,
) {
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.clearRect(0, 0, 640, 640);
  const n = (id: string) => params[id];
  g.save();
  g.translate(320 + n("offsetX"), 320 + n("offsetY"));
  g.rotate((n("angle") * Math.PI) / 180);
  g.globalAlpha = n("alpha") / 100;
  if (image) {
    const scale = (6.4 * n("zoom")) / Math.max(image.width, image.height);
    g.scale(scale, scale);
    g.drawImage(image, -image.width / 2, -image.height / 2);
  } else {
    g.scale(n("zoom") / 100, n("zoom") / 100);
    g.fillStyle = ink;
    g.fill(new Path2D(prints[print]), "evenodd");
  }
  g.restore();
  const colors = palette(g);

  if (!mode) return colors;
  const frame = g.getImageData(0, 0, 640, 640),
    pixels = frame.data;
  const color = parseInt(ink.slice(1), 16);
  const light = (i: number) =>
    i >= pixels.length || !pixels[i + 3]
      ? 255
      : 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
  for (let j = 0; j < pixels.length; j += 4) {
    const v = light(j);
    const edge =
      Math.abs(v - light(j + 4)) + Math.abs(v - light(j + 2560)) > 34;
    if (mode === 3) {
      pixels[j] = color >> 16;
      pixels[j + 1] = (color >> 8) & 255;
      pixels[j + 2] = color & 255;
      pixels[j + 3] *= 1 - v / 255;
    } else if (mode !== 4 || edge)
      pixels[j] =
        pixels[j + 1] =
        pixels[j + 2] =
          mode === 1 ? v : edge ? 0 : 255;
  }
  g.putImageData(frame, 0, 0);
  return colors;
}
