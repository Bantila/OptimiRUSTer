import { groups, type Values } from "./ui";
export const cameras: Record<string, string> = {
  "Большая нефтевышка":
    "OILRIG2HELI OILRIG2DOCK OILRIG2EXHAUST OILRIG2L1 OILRIG2L2 OILRIG2L3A OILRIG2L3B OILRIG2L4 OILRIG2L5 OILRIG2L6A OILRIG2L6B OILRIG2L6C OILRIG2L6D",
  "Малая нефтевышка":
    "OILRIG1HELI OILRIG1DOCK OILRIG1L1 OILRIG1L2 OILRIG1L3 OILRIG1L4",
  "Мирный город": "COMPOUNDSTREET COMPOUNDMUSIC COMPOUNDCRUDE COMPOUNDCHILL",
  "Бандитский лагерь": "CASINO TOWNWEAPONS AIRWOLF",
  Сфера: "DOME1 DOMETOP",
  Корабль: "CARGOBRIDGE CARGODECK CARGOSTERN CARGOHOLD1 CARGOHOLD2",
  "Ракетная шахта": "SILOEXIT1 SILOEXIT2 SILOMISSILE SILOSHIPPING SILOTOWER",
  "Паромный терминал": "FERRYDOCK FERRYPARKING FERRYUTILITIES FERRYLOGISTICS",
  Радтаун: "RADTOWNHOUSE RADTOWNSBL RADTOWNAPARTMENTS",
  Аэродром: "AIRFIELDHELIPAD",
  "Военная база": "COMPOUND****** OUTDOOR******",
  "Подводная лаборатория":
    "AUXPOWER**** BRIG**** CANTINA**** CAPTAINQUARTER**** CLASSIFIED**** CREWQUARTERS**** HALLWAY**** INFIRMARY**** LAB**** LOCKERROOM**** OPERATIONS**** SECURITYHALL**** SPECTRE**** TECHCABINET****",
};
export const gib = (v: number) => (v / 2 ** 30).toFixed(1) + " ГиБ";
export type Report = {
  at: number;
  title: string;
  fps: number;
  low: number;
  one: number;
  stalls: number;
  n: number;
  series: number[];
  revision?: string;
  build?: string;
  scene?: string;
  seconds?: number;
  graphics?: Values;
  sensors?: import("./telemetry").Summary[];
};

export function history(): Report[] {
  return JSON.parse(localStorage.optimirusterRuns || "[]");
}
export function summarize(frames: number[], title: string): Report {
  const sorted = [...frames].sort((a, b) => b - a);
  const rate = (n: number) => {
    const a = sorted.slice(0, Math.ceil(n * sorted.length));
    return +((a.length * 1000) / a.reduce((s, t) => s + t, 0)).toFixed(1);
  };
  const series: number[] = [];
  const chunk = Math.ceil(frames.length / 120);
  for (let j = 0; j < frames.length; j += chunk) {
    const a = frames.slice(j, j + chunk);
    series.push(a.reduce((s, t) => s + t, 0) / a.length);
  }
  return {
    at: Date.now(),
    title,
    fps: rate(1),
    low: rate(0.05),
    one: rate(0.01),
    stalls: sorted.filter((v) => v > 50).length,
    n: frames.length,
    series,
  };
}
export const graphicKeys = Object.values(groups)
  .slice(0, 3)
  .flatMap((g) => Object.keys(g));
export function reportGraphics(index: number, build: string): Values {
  const report = history()[index];
  if (!report?.graphics || report.build !== build)
    throw Error("Отчёт другой сборки или в нём нет снимка графики");
  return Object.fromEntries(
    graphicKeys
      .filter((k) => typeof report.graphics?.[k] === "string")
      .map((k) => [k, report.graphics![k]]),
  );
}
