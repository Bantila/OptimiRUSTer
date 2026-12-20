import catalog from "./settings.json";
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
export function toast(s: unknown) {
  window.dispatchEvent(
    new CustomEvent("optimi-message", { detail: String(s) }),
  );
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
  v === "True" ? "Вкл." : v === "False" ? "Выкл." : (v ?? "—");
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
