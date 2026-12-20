import { useEffect, useRef, useState } from "react";
import { Button } from "./components/ui/button";
import { filter, raid } from "./color";
import { draw, prints } from "./art";
import { toast, type Data } from "./ui";
import { landscape } from "./landscape";
type Sliders = [string, string, number, number, number][];
const art: Sliders = [
  ["zoom", "Размер", 5, 300, 85],
  ["angle", "Поворот", -180, 180, 0],
  ["alpha", "Непрозрачность", 0, 100, 100],
  ["offsetX", "По горизонтали", -320, 320, 0],
  ["offsetY", "По вертикали", -320, 320, 0],
];
const colors: Sliders = [
  ["saturation", "Насыщенность", 0, 250, 100],
  ["vivid", "Сочность", -100, 100, 0],
  ["light", "Яркость", -100, 100, 0],
  ["contrast", "Контраст", 0, 200, 100],
  ["divider", "Граница до / после", 0, 100, 50],
];
export function Sketch({ color = false }: { color?: boolean }) {
  const sliders = color ? colors : art,
    defaults = () => Object.fromEntries(sliders.map(([k, , , , v]) => [k, v]));
  const [params, adjust] = useState<Record<string, number>>(defaults),
    [mode, effect] = useState(0),
    [ink, tint] = useState("#e6814a"),
    [print, choose] = useState(Object.keys(prints)[0]),
    [palette, swatches] = useState<string[]>([]),
    [image, load] = useState<ImageBitmap>();
  const canvas = useRef<HTMLCanvasElement>(null),
    file = useRef<HTMLInputElement>(null),
    original = useRef<ImageData | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    async function open(f?: File) {
      if (!f) return;
      if (
        !/^image\/(png|jpeg|webp|bmp)$/.test(f.type) ||
        f.size > 16 * 1024 * 1024
      )
        return toast("Нужен PNG, JPG, WebP или BMP до 16 МБ");
      try {
        const img = await createImageBitmap(f);
        if (!alive) {
          img.close();
          return;
        }
        if (img.width * img.height > 36000000) {
          img.close();
          throw Error("Больше 36 Мп");
        }
        original.current = undefined;
        load(img);
      } catch {
        toast("Не удалось открыть снимок. Допускается до 36 Мп.");
      }
    }
    const paste = (e: ClipboardEvent) => void open(e.clipboardData?.files[0]);
    const input = file.current!;
    const change = () => {
      void open(input.files?.[0]);
      input.value = "";
    };
    input.addEventListener("change", change);
    window.addEventListener("paste", paste);
    return () => {
      alive = false;
      input.removeEventListener("change", change);
      window.removeEventListener("paste", paste);
    };
  }, []);
  useEffect(() => () => image?.close(), [image]);
  useEffect(() => {
    const c = canvas.current!;
    if (!color) {
      swatches(draw(c, image, print, mode, ink, params));
      return;
    }
    if (!original.current) {
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      if (image) {
        const scale = Math.min(1, 1000 / image.width, 820 / image.height);
        c.width = Math.max(1, Math.round(image.width * scale));
        c.height = Math.max(1, Math.round(image.height * scale));
        ctx.drawImage(image, 0, 0, c.width, c.height);
      } else landscape(c, 1);
      original.current = ctx.getImageData(0, 0, c.width, c.height);
    }
    filter(c, original.current, params);
  }, [params, mode, ink, print, image, color]);
  async function copy() {
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.current!.toBlob(resolve),
      );
      if (!blob) throw Error();
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      toast("PNG скопирован");
    } catch {
      toast("Не удалось скопировать PNG");
    }
  }
  return (
    <div className="editor">
      <p>
        {color
          ? "Сравнение на снимке не влияет на настройки дисплея."
          : "Вставьте изображение через Ctrl+V. Перенос в игру вручную."}
      </p>
      <div className="grid">
        <div>
          <canvas
            id={color ? "colorview" : "art"}
            ref={canvas}
            width="640"
            height="640"
          />
          <input
            ref={file}
            hidden
            id={color ? "shot" : "photo"}
            type="file"
            accept="image/png,image/jpeg,image/bmp,image/webp"
          />
          <div className="wrap">
            <Button onClick={() => file.current?.click()}>Открыть</Button>
            <Button onClick={copy}>Копировать PNG</Button>
            <Button onClick={() => adjust(defaults())}>Сбросить</Button>
          </div>
        </div>
        <div className="block">
          {!color && (
            <>
              <label>
                Режим
                <select
                  id="effect"
                  value={mode}
                  onChange={(e) => effect(+e.target.value)}
                >
                  {[
                    "Цвет",
                    "Чёрно-белый",
                    "Контуры",
                    "Один цвет",
                    "Цвет и грани",
                  ].map((n, j) => (
                    <option key={n} value={j}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Эскиз
                <select
                  id="template"
                  value={image ? "" : print}
                  onChange={(e) => {
                    load(undefined);
                    choose(e.target.value);
                  }}
                >
                  <option value="" disabled>
                    Своё изображение
                  </option>
                  {Object.keys(prints).map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label>
                Чернила
                <input
                  id="ink"
                  type="color"
                  value={ink}
                  onChange={(e) => tint(e.target.value)}
                />
              </label>
              <div id="palette" className="wrap">
                {palette.map((c) => (
                  <Button
                    className="swatch"
                    aria-label={c}
                    title={c}
                    key={c}
                    style={{ background: c }}
                    onClick={() => tint(c)}
                  />
                ))}
              </div>
            </>
          )}
          {sliders.map(([key, name, min, max]) => (
            <label key={key}>
              {name} · {params[key]}
              <input
                data-sketch="1"
                type="range"
                min={min}
                max={max}
                value={params[key]}
                onChange={(e) => adjust({ ...params, [key]: +e.target.value })}
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
function genes(center: string, other: string[]) {
  if (
    other.length > 8 ||
    ![center, ...other].every((v) => /^[GYHXW]{6}$/.test(v))
  )
    return "Укажите центр и от одного до восьми соседей по шесть генов G, Y, H, X, W.";
  const weight = (c: string) => ("XW".includes(c) ? 10 : 6);
  return Array.from(center, (c, j) => {
    const sums: Record<string, number> = {};
    for (const row of other)
      sums[row[j]] = (sums[row[j]] || 0) + weight(row[j]);
    const max = Math.max(...Object.values(sums));
    return max <= weight(c)
      ? c
      : Object.keys(sums)
          .filter((k) => sums[k] === max)
          .join("/");
  }).join("  ");
}
export function Calculators({ id, data }: { id: string; data: Data }) {
  const [a, set] = useState(""),
    [b, edit] = useState(""),
    [counts, update] = useState<number[]>(Object.keys(raid).map(() => 0));
  const [v, save] = useState([
    800,
    Number(data.view.cfg["input.sensitivity"] ?? 1),
    1600,
    screen.width,
    screen.height,
    4 / 3,
  ]);
  if (id === "calc0") return <Sketch color />;
  if (id === "calc1")
    return (
      <div>
        <p>
          Каждый итог рассчитан отдельно для целых построек без урона соседям.
        </p>
        <div className="grid">
          {Object.keys(raid).map((name, j) => (
            <label key={name}>
              {name}
              <input
                type="number"
                id={"wall" + j}
                min={0}
                max={100}
                value={counts[j]}
                onChange={(e) =>
                  update(counts.map((n, k) => (k === j ? +e.target.value : n)))
                }
              />
            </label>
          ))}
        </div>
        <div id="raid">
          {counts.some((n) => !Number.isInteger(n) || n < 0 || n > 100)
            ? "Нужно целое число от 0 до 100"
            : ["Ракеты", "C4", "Сумки", "Разрывные патроны"].map((name, j) => {
                const n = Object.values(raid).reduce(
                  (s, c, k) => s + counts[k] * c[j],
                  0,
                );
                return (
                  <div className="row" key={name}>
                    {name} · {n}
                    <strong>
                      {(n * [1400, 2200, 480, 25][j]).toLocaleString("ru-RU")}{" "}
                      серы
                    </strong>
                  </div>
                );
              })}
        </div>
      </div>
    );
  if (id === "calc2")
    return (
      <div>
        <label>
          Центр
          <input
            id="center"
            maxLength={6}
            value={a}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label>
          Соседние растения
          <textarea
            id="neighbors"
            value={b}
            onChange={(e) => edit(e.target.value)}
          />
        </label>
        <pre id="genes">
          {genes(a.trim().toUpperCase(), b.trim().toUpperCase().split(/\s+/))}
        </pre>
      </div>
    );
  return (
    <div>
      <div className="grid">
        {[
          "Текущий DPI",
          "Чувствительность",
          "Новый DPI",
          "Ширина",
          "Высота",
        ].map((label, i) => (
          <label key={label}>
            {label}
            <input
              type="number"
              step="any"
              min="0.001"
              value={v[i]}
              onChange={(e) =>
                save(v.map((x, j) => (i === j ? +e.target.value : x)))
              }
            />
          </label>
        ))}
        <label>
          Пропорции
          <select
            value={v[5]}
            onChange={(e) => save([...v.slice(0, 5), +e.target.value])}
          >
            {[
              [4, 3],
              [16, 10],
              [16, 9],
              [21, 9],
            ].map(([x, y]) => (
              <option key={x / y} value={x / y}>
                {x}:{y}
              </option>
            ))}
          </select>
        </label>
      </div>
      <pre>
        {v.every((n) => n > 0)
          ? "Чувствительность " +
            ((v[0] * v[1]) / v[2]).toFixed(4) +
            "\nПо высоте " +
            Math.round(v[4] * v[5]) +
            " × " +
            v[4] +
            "\nПо ширине " +
            v[3] +
            " × " +
            Math.round(v[3] / v[5])
          : "Проверьте значения"}
      </pre>
    </div>
  );
}
