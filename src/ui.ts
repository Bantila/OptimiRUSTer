import catalog from "./settings.json";
import {
  createIcons,
  Monitor,
  SlidersHorizontal,
  Keyboard,
  Crosshair,
  Layers,
  Activity,
  Cctv,
  Server,
  Play,
  RotateCcw,
  RefreshCw,
  Search,
  Save,
  Check,
  X,
  Plus,
  Copy,
  ChevronRight,
  Wrench,
  Trash2,
  ArrowRight,
  ShieldCheck,
  Cpu,
  Database,
  MemoryStick,
  Gauge,
  ChartNoAxesCombined,
  History,
  FolderOpen,
  Pencil,
  Eye,
  Box,
  AudioLines,
  Info,
  CircleCheck,
  Download,
  MoveUp,
  MoveDown,
  Settings2,
  Dot,
  Timer,
} from "lucide";
export const icons = () =>
  createIcons({
    icons: {
      Monitor,
      SlidersHorizontal,
      Keyboard,
      Crosshair,
      Layers,
      Activity,
      Cctv,
      Server,
      Play,
      RotateCcw,
      RefreshCw,
      Search,
      Save,
      Check,
      X,
      Plus,
      Copy,
      ChevronRight,
      Wrench,
      Trash2,
      ArrowRight,
      ShieldCheck,
      Cpu,
      Database,
      MemoryStick,
      Gauge,
      ChartNoAxesCombined,
      History,
      FolderOpen,
      Pencil,
      Eye,
      Box,
      AudioLines,
      Info,
      CircleCheck,
      Download,
      MoveUp,
      MoveDown,
      Settings2,
      Dot,
      Timer,
    },
  });
export const i = (name: string) => `<i data-lucide="${name}"></i>`;
export const el = <T extends HTMLElement = HTMLElement>(sel: string) =>
  document.querySelector<T>(sel)!;
export const esc = (s: unknown) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export const button = (
  act: string,
  label: string,
  icon = "",
  cls = "",
  attrs = "",
) =>
  `<button type="button" class="${cls}" data-act="${esc(act)}" ${attrs}>${icon ? i(icon) : ""}${esc(label)}</button>`;
export type Values = Record<string, string>;
export type View = { cfg: Values; binds: Values; revision: string };
export type Stats = {
  cpu: string;
  usage: number | null;
  gpu: string[];
  ram: number;
  available: number;
  free: number;
  total: number;
  threads: number;
  blocked: string | null;
};
export type Profile = { id: string; name: string; revision: string };
export type Data = {
  dir: string;
  base: string;
  build: string;
  view: View;
  stats: Stats;
  profiles: Profile[];
  archive: Profile[];
};
export type Specs = Record<
  string,
  Record<string, [string, number?, number?, number?]>
>;
export const groups = catalog as unknown as Specs;
export const fields = Object.assign({}, ...Object.values(groups)) as Record<
  string,
  (string | number)[]
>;
let timeout = 0;
export function toast(s: unknown) {
  const t = el("#toast");
  t.textContent = String(s);
  t.hidden = false;
  clearTimeout(timeout);
  timeout = window.setTimeout(() => (t.hidden = true), 5200);
}
export const dialog = el<HTMLDialogElement>("dialog");
export function modal(title: string, html: string, buttons: string) {
  dialog.innerHTML = `<div class="line"><h2 id="dialog-title">${esc(title)}</h2>${button("close", "", "X", "plain", 'aria-label="Закрыть"')}</div><section>${html}</section><div class="actions">${button("close", "Отмена")}${buttons}</div>`;
  if (!dialog.open) dialog.showModal();
  icons();
}
export const date = (n: number) =>
  new Date(n).toLocaleString("ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
  });
export function copy(s: string) {
  return navigator.clipboard
    .writeText(s)
    .then(() => toast("Скопировано"))
    .catch(() => toast("Буфер обмена недоступен"));
}
export const nice = (v: string | undefined) =>
  v === "True" ? "Вкл." : v === "False" ? "Выкл." : esc(v ?? "—");
export const presets = ["Больше FPS", "Баланс", "Детализация", "Бой"];
const options: Record<string, (number | boolean)[]> = {
  "graphics.drawdistance": [1200, 1800, 2500],
  "graphics.renderscale": [0.75, 0.9, 1],
  "graphicssettings.globaltexturemipmaplimit": [2, 1, 0],
  "graphics.af": [1, 4, 16],
  "graphicssettings.shadowqualitypreset": [0, 1, 3],
  "graphics.shadowlights": [0, 1, 3],
  "graphics.contactshadows": [false, false, true],
  "graphics.dof": [false, false, false],
  "effects.ao": [false, false, true],
  "effects.bloom": [false, false, true],
  "effects.motionblur": [false, false, false],
  "effects.sharpen": [true, true, true],
  "effects.shafts": [false, false, true],
  "effects.lensdirt": [false, false, false],
  "effects.vignet": [false, false, false],
  "effects.maxgibs": [0, 100, 500],
  "mesh.quality": [50, 100, 180],
  "grass.quality": [0, 40, 90],
  "tree.quality": [50, 100, 180],
  "terrain.quality": [30, 60, 95],
  "particle.quality": [20, 50, 100],
  "decor.quality": [0, 40, 90],
  "water.quality": [0, 1, 2],
  "water.reflections": [0, 1, 2],
};
export const preset = (n: number): Values =>
  n === 3
    ? {
        ...preset(0),
        "graphics.drawdistance": "2500",
        "graphics.fov": "90",
        "graphics.renderscale": "1",
        "graphics.af": "4",
        "mesh.quality": "100",
        "graphicssettings.globaltexturemipmaplimit": "1",
      }
    : Object.fromEntries(
        Object.entries(options).map(([k, a]) => [
          k,
          a[n] === true ? "True" : a[n] === false ? "False" : String(a[n]),
        ]),
      );
export function crosshair(v: Values, moving = false) {
  const num = (key: string) =>
    Math.min(50, Math.max(0, Number(v["crosshair." + key]) || 0));
  const col = (key: string) =>
    /^#[0-9a-f]{6}$/i.test(v["crosshair." + key])
      ? v["crosshair." + key]
      : "#ffffff";
  const len = num("line_length"),
    gap =
      num("line_gap") +
      (moving && v["crosshair.dynamic_spacing"] === "True"
        ? 6 * num("dynamic_spacing_scale")
        : 0),
    dot = num("dot_size") / 2,
    w = num("line_thickness");
  const shape = `<g fill="${col("fill_color")}" fill-opacity="${num("fill_opacity")}" stroke="${col("outline_color")}" stroke-width="${v["crosshair.outline"] === "True" ? num("outline_thickness") : 0}" stroke-opacity="${num("outline_opacity")}">
 ${(num("style") === 1 ? [] : num("style") === 2 ? [0, 90, 180] : [0, 90, 180, 270]).map((deg) => `<rect transform="rotate(${deg})" x="${gap}" y="${-w / 2}" width="${len}" height="${w}"/>`).join("")}
 ${num("dot_shape") === 1 ? `<rect x="${-dot}" y="${-dot}" width="${dot * 2}" height="${dot * 2}"/>` : `<circle r="${dot}"/>`}</g>`;
  return `<svg viewBox="-70 -70 140 140">${v["client.crosshair"] === "False" ? "" : shape}</svg>`;
}
