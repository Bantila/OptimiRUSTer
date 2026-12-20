import { el, button as b, toast } from "./ui";
import { landscape } from "./landscape";
const raid: Record<string, number[]> = {
  "Деревянная дверь": [1, 1, 2, 19],
  "Железная дверь": [2, 1, 4, 63],
  "Гаражная дверь": [3, 2, 9, 150],
  "Бронированная дверь": [5, 3, 15, 250],
  "Каменная стена": [4, 2, 10, 185],
  "Металлическая стена": [8, 4, 23, 400],
  "Бронированная стена": [15, 8, 46, 799],
  "Люк с лестницей": [2, 1, 4, 63],
};
const range = (
  key: string,
  name: string,
  min: number,
  max: number,
  v: number,
) =>
  `<label>${name}<input data-calc type="range" id="${key}" min="${min}" max="${max}" value="${v}"><output id="v-${key}"></output></label>`;
export function calculators() {
  return `<details class="block calc"><summary>Цвет и яркость · сравнить на снимке</summary>
 <p>Локальный предпросмотр. На игру и настройки монитора не влияет.</p>
 <div class="grid"><div><canvas id="colorview"></canvas><input id="shot" type="file" accept="image/png,image/webp,image/jpeg" hidden><div class="wrap">${b("shot", "Открыть снимок", "FolderOpen")}${b("resetcolor", "Сбросить", "RotateCcw")}</div></div><div>
 ${range("saturation", "Насыщенность", 0, 250, 100)}${range("vivid", "Сочность", -100, 100, 0)}${range("light", "Яркость", -100, 100, 0)}${range("contrast", "Контраст", 0, 200, 100)}${range("divider", "Граница до / после", 0, 100, 50)}</div></div></details>
 <details class="block calc"><summary>Стоимость рейда</summary><p>Для полной прочности, без урона по соседним блокам. Каждая строка итога — отдельный способ.</p><div class="grid">${Object.keys(
   raid,
 )
   .map(
     (name, j) =>
       `<label>${name}<input type="number" min="0" max="100" step="1" data-calc id="wall${j}" value="0"></label>`,
   )
   .join("")}</div><div id="raid"></div></details>
 <details class="block calc"><summary>Скрещивание растений в Rust</summary><p>Введите по шесть игровых символов G, Y, H, X или W. Соседи одного вида, до восьми строк. Равный вес отмечен вариантами через дробь.</p>
 <div class="grid"><label>Центр<input data-calc id="center" maxlength="6" placeholder="XXXXXX"></label><label>Соседние растения<textarea data-calc rows="4" id="neighbors" placeholder="GGGYYY&#10;GGGYYY"></textarea></label></div><pre id="genes"></pre></details>`;
}
const val = (id: string) => el<HTMLInputElement>("#" + id).value;
let original: ImageData | undefined;
function color() {
  const canvas = el<HTMLCanvasElement>("#colorview"),
    ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  if (!original) {
    landscape(canvas, 1);
    original = ctx.getImageData(0, 0, canvas.width, canvas.height);
  }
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
  for (const slider of document.querySelectorAll<HTMLInputElement>(
    "[data-calc][type=range]",
  ))
    el("#v-" + slider.id).textContent = slider.value + "%";
}
export function updateCalculators() {
  if (!el("#raid")) return;
  const counts = Object.keys(raid).map((_, j) => Number(val("wall" + j)));
  el("#raid").innerHTML = counts.some(
    (n) => !Number.isInteger(n) || n < 0 || n > 100,
  )
    ? "<p>Укажите целые значения от 0 до 100.</p>"
    : ["Ракеты", "C4", "Сумки", "Разрывные патроны"]
        .map((unit, k) => {
          const n = Object.values(raid).reduce(
            (sum, cost, j) => sum + counts[j] * cost[k],
            0,
          );
          return `<div class="row"><span>${unit} · ${n}</span><strong>${(n * [1400, 2200, 480, 25][k]).toLocaleString("ru-RU")} серы</strong></div>`;
        })
        .join("");
  const center = val("center").trim().toUpperCase(),
    other = val("neighbors").trim().toUpperCase().split(/\s+/);
  const weight = (c: string) => ("XW".includes(c) ? 10 : 6);
  el("#genes").textContent =
    other.length > 8 || ![center, ...other].every((x) => /^[GYHXW]{6}$/.test(x))
      ? "Введите центр и от одного до восьми соседей."
      : Array.from(center, (c, j) => {
          const sums: Record<string, number> = {};
          for (const neighbor of other) {
            const g = neighbor[j];
            sums[g] = (sums[g] || 0) + weight(g);
          }
          const max = Math.max(...Object.values(sums));
          return max <= weight(c)
            ? c
            : Object.keys(sums)
                .filter((k) => sums[k] === max)
                .join("/");
        }).join("  ");
  color();
}
document.addEventListener("input", (ev) => {
  if ((ev.target as HTMLElement).hasAttribute("data-calc")) updateCalculators();
});
document.addEventListener("change", async (ev) => {
  const t = ev.target as HTMLInputElement;
  if (t.id !== "shot" || !t.files?.length) return;
  const f = t.files[0];
  if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 16 * 1024 * 1024)
    return toast("Выберите PNG, JPG или WebP до 16 МБ");
  try {
    const bitmap = await createImageBitmap(f);
    const c = document.createElement("canvas"),
      s = Math.min(1, 1000 / bitmap.width, 820 / bitmap.height);
    c.width = Math.max(1, Math.round(bitmap.width * s));
    c.height = Math.max(1, Math.round(bitmap.height * s));
    const ctx = c.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0, c.width, c.height);
    bitmap.close();
    original = ctx.getImageData(0, 0, c.width, c.height);
    updateCalculators();
  } catch {
    toast("Не удалось прочитать изображение");
  }
});
