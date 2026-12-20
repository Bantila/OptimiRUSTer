import { el, button as b, toast } from "./ui";
let image: ImageBitmap | undefined;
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
 <div class="block"><label>Режим<select data-sketch="1" id="effect"><option>Цвет</option><option>Чёрно-белый</option><option>Контуры</option><option>Один цвет</option><option>Цвет и грани</option></select></label><input id="ink" data-sketch="1" type="color" value="#212433">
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
    g.fillStyle = "#df6e3a";
    g.fill(
      new Path2D(
        "M0 -240L215 -120V120L0 240L-215 120V-120ZM0 -158L-137 -78V78L0 158L137 78V-78ZM-44 -44H44V44H-44Z",
      ),
      "evenodd",
    );
  }
  g.restore();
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
  if (t.id === "photo") loadPhoto(t.files?.[0]);
});
document.addEventListener("input", (ev) => {
  if ((ev.target as HTMLElement).dataset.sketch) paint();
});
document.addEventListener("paste", (ev) => {
  if (el("#art")) loadPhoto(ev.clipboardData?.files[0]);
});
