import { calculators, updateCalculators } from "./calculators";
import { sketch } from "./sketch";
import { modal, dialog } from "./ui";
import { players } from "./players";
import { invoke } from "@tauri-apps/api/core";
import {
  el,
  esc,
  i,
  button as b,
  toast,
  date,
  copy,
  icons,
  type Stats,
  type Data,
} from "./ui";
const cameras: Record<string, string> = {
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
const gib = (v: number) => (v / 2 ** 30).toFixed(1) + " ГиБ";
export function statsHtml(s: Stats) {
  const meter = (icon: string, name: string, total: number, free: number) =>
    `<div class="block"><h3>${i(icon)}${name}</h3><strong>${total ? gib(total - free) + " из " + gib(total) : "Нет данных"}</strong><progress value="${total - free}" max="${total || 1}"></progress><p>Свободно ${gib(free)}</p></div>`;
  return `<div class="grid"><div class="block"><h3>${i("Cpu")}Процессор</h3><strong>${esc(s.cpu) || "Не определён"}</strong><p>Доступно потоков · ${s.threads}</p></div>
 <div class="block"><h3>${i("Monitor")}Видеоадаптеры</h3><strong>${s.gpu.map(esc).join("<br>") || "Не определены"}</strong><p>По данным драйверов Windows</p></div>
 ${meter("MemoryStick", "Память", s.ram, s.available)}${meter("Database", "Диск с игрой", s.total, s.free)}</div>`;
}
const input = (id: string, label: string, v: number, min = 1, max = 100000) =>
  `<label>${label}<input type="number" id="${id}" data-tool="1" min="${min}" max="${max}" value="${v}"></label>`;
type Report = {
  at: number;
  title: string;
  fps: number;
  low: number;
  one: number;
  stalls: number;
  n: number;
  series: number[];
};
let until = 0;
function history(): Report[] {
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
function bench() {
  const list = history();
  return `<div class="block"><h3>${i("Activity")}Замер кадров RustClient.exe</h3><p>Зайдите на сервер, запустите замер и вернитесь в игру. Для сравнения повторите тот же маршрут. Время в меню и в фоне тоже попадает в отчёт.</p>
 <div class="wrap"><input id="runName" placeholder="Название теста" maxlength="60"><select id="duration"><option value="30">30 секунд</option><option value="60">1 минута</option><option value="180">3 минуты</option></select>${b("run", "Начать замер", "Play", "primary", until ? "disabled" : "")}</div><p id="timer"></p></div>
 ${
   list.length
     ? `<h3>Локальный рейтинг по среднему FPS</h3><div class="panel">${[...list]
         .sort((a, b) => b.fps - a.fps)
         .slice(0, 5)
         .map(
           (r, j) =>
             `<div class="row"><div>${j + 1}. ${esc(r.title)}<small>${date(r.at)}</small></div><strong>${r.fps} FPS</strong></div>`,
         )
         .join("")}</div>`
     : ""
 }
 <h3>История замеров</h3>${
   list
     .map((r, j) => {
       const prior = list[j + 1],
         diff = prior ? (r.fps - prior.fps).toFixed(1) : "";
       const peak = Math.max(...r.series);
       const points = r.series
         .map(
           (t, x) =>
             `${(x * 400) / Math.max(1, r.series.length - 1)},${48 - (44 * t) / peak}`,
         )
         .join(" ");
       return `<div class="block report"><div class="line"><strong>${esc(r.title)}</strong><small>${date(r.at)} · ${r.n} кадров</small></div>
 <div class="metrics">${[
   ["Средний FPS", r.fps],
   ["5% Low", r.low],
   ["1% Low", r.one],
   ["Кадры > 50 мс", r.stalls],
 ]
   .map(([k, v]) => `<div><small>${k}</small>${v}</div>`)
   .join("")}</div>
 <svg class="chart" viewBox="0 0 400 50" preserveAspectRatio="none"><polyline points="${esc(points)}" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>
 <small>Среднее время кадра по группам, пик ${peak.toFixed(1)} мс ${prior ? " · К предыдущему замеру " + (+diff > 0 ? "+" : "") + diff + " FPS" : ""}</small></div>`;
     })
     .join("") || "<p>Здесь появятся последние 30 отчётов.</p>"
 }`;
}
export function extra(page: number, q: string, d: Data) {
  if (page === 11) return sketch();
  if (page === 10) return players();
  if (page === 5)
    return `<div id="stats">${statsHtml(d.stats)}</div><h3>Установка Rust</h3><div class="panel"><div class="row"><code>${esc(d.dir)}</code>${b("copy:" + d.dir, "Путь", "Copy")}</div><div class="row">Параметров в client.cfg<strong>${Object.keys(d.view.cfg).length}</strong></div><div class="row">Сборка Steam<strong>${esc(d.build)}</strong></div></div>`;
  if (page === 6) return bench();
  if (page === 7)
    return (
      `<p>Нажмите код для копирования. Вместо звёздочек подставьте цифры со станции на текущей карте.</p>` +
      (Object.entries(cameras)
        .map(([name, s]) => {
          const codes = s
            .split(" ")
            .filter((c) =>
              (name + " " + c).toLowerCase().includes(q.toLowerCase()),
            );
          return codes.length
            ? `<h3>${name}</h3><div class="wrap cameras">${codes.map((c) => b("copy:" + c, c, "Copy")).join("")}</div>`
            : "";
        })
        .join("") || "<p>Камеры не найдены</p>")
    );
  if (page === 8)
    return `<div class="block"><h3>Параметры Rust Dedicated Server</h3><p>Конструктор команды для установленного сервера. Привязка к 127.0.0.1 для локальной игры. Требуется установленный сервер. Новый seed или размер создаёт отдельную папку мира. Для остановки введите quit в консоли сервера.</p><div class="grid">${input("seed", "Seed", 1234, 0, 2147483647)}${input("world", "Размер карты", 3500, 1000, 6000)}${input("port", "Порт", 28015, 1024, 65532)}${input("players", "Лимит игроков", 4, 1, 500)}</div><pre id="launch"></pre><div class="wrap">${b("server", "Запустить локально", "Play", "primary")}${b("copycmd", "Копировать команду", "Copy")}</div><h3>Подключение через F1</h3><pre id="join"></pre>${b("copyjoin", "Копировать", "Copy")}</div>`;
  return (
    calculators() +
    `<div class="grid"><div class="block"><h3>Чувствительность мыши</h3>${input("dpi", "Текущий DPI", 800)}<label>Чувствительность<input data-tool="1" id="sens" type="number" step="any" min="0.001" value="${esc(d.view.cfg["input.sensitivity"] ?? 1)}"></label>${input("newdpi", "Новый DPI", 1600)}<pre id="result"></pre></div>
 <div class="block"><h3>Пропорции экрана</h3>${input("width", "Ширина", screen.width)}${input("height", "Высота", screen.height)}<label>Целевые пропорции<select data-tool="1" id="ratio"><option value="1.33333333">4:3</option><option value="1.6">16:10</option><option value="1.7777778">16:9</option><option value="2.3333333">21:9</option></select></label><pre id="aspect"></pre><small>Только расчёт. Режим монитора не меняется.</small></div></div>`
  );
}
const value = (id: string) => Number(el<HTMLInputElement>("#" + id).value);
export function updateTools() {
  updateCalculators();
  const valid = Array.from(
    document.querySelectorAll<HTMLInputElement>("input[data-tool]"),
  ).every((t) => t.validity.valid && t.value !== "");
  if (el("#launch")) {
    el("#launch").textContent = valid
      ? `RustDedicated.exe -batchmode +server.ip 127.0.0.1 +server.port ${value("port")} +server.level "Procedural Map" +server.seed ${value("seed")} +server.worldsize ${value("world")} +server.maxplayers ${value("players")} +server.hostname "OptimiRUSTer" +server.identity "optimiruster_${value("seed")}_${value("world")}"`
      : "Проверьте параметры";
    el("#join").textContent = valid
      ? `client.connect 127.0.0.1:${value("port")}`
      : "";
    document
      .querySelectorAll<HTMLButtonElement>(
        '[data-act^="copy"],[data-act="server"]',
      )
      .forEach((btn) => (btn.disabled = !valid));
  }
  if (el("#result")) {
    el("#result").textContent = valid
      ? "Новая чувствительность  " +
        ((value("dpi") * value("sens")) / value("newdpi")).toFixed(4)
      : "Проверьте ввод";
    el("#aspect").textContent = valid
      ? `По высоте  ${Math.round(value("height") * value("ratio"))} × ${value("height")}\nПо ширине  ${value("width")} × ${Math.round(value("width") / value("ratio"))}`
      : "Проверьте ввод";
  }
}
setInterval(() => {
  if (until && el("#timer"))
    el("#timer").textContent =
      `Идёт запись · осталось ${Math.max(0, Math.ceil((until - Date.now()) / 1000))} с`;
}, 500);
export async function extraAction(a: string, _k: string, body: () => void) {
  if (a === "server") {
    const path = await invoke<string>("server_path");
    modal(
      "Запуск отдельного сервера",
      `<p>Проверьте путь к RustDedicated.exe. Сервер запустится из этой папки в отдельном процессе и продолжит работать после выхода из OptimiRUSTer.</p><pre id="serverPath">${esc(path)}</pre><pre>${esc(el("#launch").textContent)}</pre>`,
      b("confirmserver", "Запустить", "Play", "primary"),
    );
  }
  if (a === "confirmserver") {
    const pid = await invoke("start_server", {
      path: el("#serverPath").textContent,
      seed: value("seed"),
      world: value("world"),
      port: value("port"),
      players: value("players"),
    });
    dialog.close();
    toast(
      "Создан процесс " + pid + ". Дождитесь загрузки мира в консоли сервера.",
    );
  }
  if (a === "shot") el("#shot").click();
  if (a === "resetcolor") {
    for (const t of document.querySelectorAll<HTMLInputElement>(
      "[data-calc][type=range]",
    ))
      t.value = t.defaultValue;
    updateCalculators();
  }
  if (a === "copycmd" || a === "copyjoin")
    await copy(el(a === "copycmd" ? "#launch" : "#join").textContent!);
  if (a === "run" && !until) {
    const seconds = value("duration"),
      title = el<HTMLInputElement>("#runName").value.trim() || "Rust";
    until = Date.now() + seconds * 1000;
    el<HTMLButtonElement>("[data-act=run]").disabled = true;
    invoke<number[]>("capture", { seconds })
      .then((frames) => {
        localStorage.optimirusterRuns = JSON.stringify(
          [summarize(frames, title), ...history()].slice(0, 30),
        );
        toast("Отчёт сохранён");
      })
      .catch(toast)
      .finally(() => {
        until = 0;
        if (el("#timer")) {
          body();
          icons();
        }
      });
  }
}
