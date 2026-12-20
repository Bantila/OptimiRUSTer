import { el, button as b, toast } from "./ui";
let image: ImageBitmap | undefined;
const prints: Record<string, string> = {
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
let print = Object.keys(prints)[0];
function palette(g: CanvasRenderingContext2D) {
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
  el("#palette").innerHTML =
    Array.from(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(
        ([c]) =>
          `<button class="swatch" title="${c}" aria-label="Цвет ${c}" data-ink="${c}" style="background:${c}"></button>`,
      )
      .join("") || "Нет непрозрачных пикселей";
}
document.addEventListener("click", (ev) => {
  const c = (ev.target as HTMLElement).dataset.ink;
  if (c) {
    el<HTMLInputElement>("#ink").value = c;
    paint();
  }
});

export function sketch() {
  const slider = (
    id: string,
    label: string,
    min: number,
    max: number,
    value: number,
  ) =>
    `<label>${label}<input type="range" min="${min}" max="${max}" value="${value}" id="${id}" data-sketch="1"></label>`;
  return `<p>Подготовьте эскиз татуировки. Вставьте картинку через Ctrl+V или откройте PNG, JPG, BMP или WebP. Перенос в игру вручную.</p>
 <div class="grid"><div><canvas id="art" width="640" height="640"></canvas><div class="wrap"><input hidden type="file" id="photo" accept="image/png,image/jpeg,image/bmp,image/webp">${b("photo", "Открыть", "FolderOpen")}${b("getart", "Копировать PNG", "Copy")}</div></div>
 <div class="block"><label>Режим<select data-sketch="1" id="effect"><option>Цвет</option><option>Чёрно-белый</option><option>Контуры</option><option>Один цвет</option><option>Цвет и грани</option></select></label><label>Встроенный эскиз<select id="template"><option disabled ${image ? "selected" : ""}>Своё изображение</option>${Object.keys(
   prints,
 )
   .map(
     (n) => `<option ${!image && print === n ? "selected" : ""}>${n}</option>`,
   )
   .join(
     "",
   )}</select></label><label>Цвет чернил<input id="ink" data-sketch="1" type="color" value="#e6814a"></label><small>Основные цвета исходника</small><div class="wrap" id="palette"></div>
 ${slider("zoom", "Размер", 5, 300, 85)}${slider("angle", "Поворот", -180, 180, 0)}${slider("alpha", "Непрозрачность", 0, 100, 100)}${slider("offsetX", "По горизонтали", -320, 320, 0)}${slider("offsetY", "По вертикали", -320, 320, 0)}</div></div>`;
}
export function paint() {
  const canvas = el<HTMLCanvasElement>("#art");
  if (!canvas) return;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.clearRect(0, 0, 640, 640);
  const n = (id: string) => Number(el<HTMLInputElement>("#" + id).value);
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
    g.fillStyle = el<HTMLInputElement>("#ink").value;
    g.fill(new Path2D(prints[print]), "evenodd");
  }
  g.restore();
  palette(g);
  const mode = el<HTMLSelectElement>("#effect").selectedIndex;
  if (!mode) return;
  const frame = g.getImageData(0, 0, 640, 640),
    pixels = frame.data;
  const color = parseInt(el<HTMLInputElement>("#ink").value.slice(1), 16);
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
}
async function loadPhoto(f?: File) {
  if (!f) return;
  if (
    !["image/png", "image/jpeg", "image/webp", "image/bmp"].includes(f.type) ||
    f.size > 16 * 1024 * 1024
  )
    return toast("Выберите PNG, JPG, WebP или BMP до 16 МБ");
  try {
    const img = await createImageBitmap(f);
    image?.close();
    image = img;
    if (el("#template")) el<HTMLSelectElement>("#template").selectedIndex = 0;
    paint();
  } catch {
    toast("Не удалось открыть изображение");
  }
}
export async function copyArt() {
  const blob = await new Promise<Blob | null>((resolve) =>
    el<HTMLCanvasElement>("#art").toBlob(resolve),
  );
  if (blob) {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    toast("PNG скопирован");
  }
}
document.addEventListener("change", (ev) => {
  const t = ev.target as HTMLInputElement;
  if (t.id === "template" && Object.hasOwn(prints, t.value)) {
    print = t.value;
    image?.close();
    image = undefined;
    paint();
  }
  if (t.id === "photo") loadPhoto(t.files?.[0]);
});
document.addEventListener("input", (ev) => {
  if ((ev.target as HTMLElement).dataset.sketch) paint();
});
document.addEventListener("paste", (ev) => {
  if (el("#art")) loadPhoto(ev.clipboardData?.files[0]);
});
