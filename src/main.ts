import "./style.css";
import { chrome, status, clearPanel, mountPanel } from "./shell";
import { library, keyboard, catalog } from "./binds";
import { paint, copyArt } from "./sketch";
import { invoke } from "@tauri-apps/api/core";
import {
  el,
  esc,
  i,
  button as b,
  modal,
  dialog,
  icons,
  toast,
  presets,
  preset,
  fields,
  groups,
  crosshair,
  date,
  nice,
  copy,
  type Values,
  type View,
  type Data,
  type Stats,
} from "./ui";
import { landscape } from "./landscape";
import {
  extra,
  extraAction,
  updateTools,
  statsHtml,
  reportGraphics,
} from "./tools";
const articles = el("article");
let moving = false,
  backdrop = 1;
let data: Data,
  page = 0,
  tab = 0,
  search = "",
  restore = "",
  scope = "both",
  busy = false;
let cfg: Values = {},
  binds: Values = {};
const values = () => ({ ...data.view.cfg, ...cfg });
const bindings = () => ({ ...data.view.binds, ...binds });
const count = () => Object.keys(cfg).length + Object.keys(binds).length;
const args = () => ({ cfg, binds, revision: data.view.revision });
const input = (sel: string) => el<HTMLInputElement>(sel);
const groupsFor = () =>
  Object.keys(groups).slice(
    ...((page === 0 ? [0, 3] : page === 1 ? [3, 6] : [6, 7]) as [
      number,
      number,
    ]),
  );
function footer() {
  status(count(), data.stats.blocked);
  icons();
}
function render() {
  chrome(page, data, search);
  body();
  footer();
}
function body() {
  clearPanel();
  articles.innerHTML =
    page >= 12
      ? '<div id="workshop"></div>'
      : page === 0 || page === 1 || page === 3
        ? settings()
        : page === 2
          ? bindPage()
          : page === 4
            ? profiles()
            : extra(page, search, data);
  if (page === 9) {
    articles.insertAdjacentHTML("afterbegin", '<div id="workshop"></div>');
    articles
      .querySelectorAll<HTMLDetailsElement>(".calc")
      .forEach((d) => (d.hidden = true));
    el("#dimensions").hidden = true;
  }
  mountPanel(page, data);
  articles
    .querySelectorAll<HTMLCanvasElement>("canvas[data-theme]")
    .forEach((c) => landscape(c, Number(c.dataset.theme)));
  icons();
  updateTools();
  paint();
}
function settings() {
  const list = groupsFor();
  const html = list
    .map((group, j) => {
      if (!search && j !== tab) return "";
      const rows = Object.keys(groups[group])
        .filter(
          (k) =>
            k in data.view.cfg &&
            (k + " " + fields[k][0])
              .toLowerCase()
              .includes(search.toLowerCase()),
        )
        .map(row)
        .join("");
      return rows
        ? `${search ? `<h3>${group}</h3>` : ""}<div class="panel">${rows}</div>`
        : "";
    })
    .join("");
  const lead =
    page === 0 && !search
      ? `<div class="presets">${presets.map((name, j) => `<button data-act="preset:${j}"><canvas data-theme="${j}"></canvas><div>${i(["Gauge", "SlidersHorizontal", "Eye", "Crosshair"][j])}<strong>${name}</strong></div></button>`).join("")}</div>`
      : "";
  const tabs =
    !search && list.length > 1
      ? `<div class="tabs">${list.map((name, j) => b("tab:" + j, name, "", tab === j ? "selected" : "", `aria-pressed="${tab === j}"`)).join("")}</div>`
      : "";
  const content = html || empty("Нет подходящих параметров в client.cfg");
  if (page === 3)
    return `<div class="split"><div>${content}</div><div class="sticky"><div class="sight"><canvas data-theme="${backdrop}"></canvas><div id="target">${crosshair(values(), moving)}</div></div><label>Фон прицела<select id="backdrop">${["Закат", "Дозор", "Перевал", "Полигон", "Тундра", "Ночь", "Пустыня", "Туман"].map((n, j) => `<option value="${j}" ${j === backdrop ? "selected" : ""}>${n}</option>`).join("")}</select></label><label class="choice"><input id="movement" type="checkbox" ${moving ? "checked" : ""}>Показать зазор при движении</label><p>Условная схема. Реальный зазор зависит от оружия.</p><div class="wrap">${["Точка", "Тонкий", "Контраст", "Т-образный", "Бирюза", "Рубин"].map((v, j) => b("aim:" + j, v)).join("")}</div></div></div>`;
  return lead + tabs + content;
}
function row(k: string) {
  const [name, min, max, step] = fields[k],
    v = cfg[k] ?? data.view.cfg[k];
  const attr = `data-key="${k}" aria-label="${esc(name)}"`;
  const pct = Math.max(
    0,
    Math.min(100, ((+v - Number(min)) * 100) / (Number(max) - Number(min))),
  );
  const control =
    min === undefined
      ? `<input type="checkbox" ${attr} ${v === "True" ? "checked" : ""}>`
      : min === "color"
        ? `<input type="color" ${attr} value="${esc(v)}">`
        : `<input type="range" ${attr} min="${min}" max="${max}" step="${step}" value="${esc(v)}" style="--pct:${pct}%"><input type="number" data-num="${k}" aria-label="Значение • ${esc(name)}" min="${min}" max="${max}" step="any" value="${esc(v)}">`;
  return `<div class="row ${k in cfg ? "changed" : ""}"><div>${name}<small>${k}</small></div><div class="controls">${control}${b("undo:" + k, "", "RotateCcw", "plain undo", 'title="Вернуть исходное" aria-label="Отменить"')}</div></div>`;
}
function empty(text: string) {
  return `<p class="empty">${esc(text)}</p>`;
}
function queue(k: string, v: string, bind = false) {
  const base = bind ? data.view.binds : data.view.cfg,
    draft = bind ? binds : cfg;
  if (!bind && !(k in base)) return;
  if ((base[k] ?? "") === v) delete draft[k];
  else draft[k] = v;
}
function bulk(changes: Values) {
  for (const [k, v] of Object.entries(changes)) queue(k, v);
  body();
  footer();
}
function bindPage() {
  const all = bindings();
  return `<div class="line"><p>${Object.values(all).filter(Boolean).length} назначений в keys.cfg</p>${b("newbind", "Создать бинд", "Plus", "primary")}</div>${search ? "" : keyboard(all, binds)}<div class="panel">${
    Object.entries(all)
      .filter(([k, v]) =>
        (k + " " + v).toLowerCase().includes(search.toLowerCase()),
      )
      .map(
        ([k, v]) =>
          `<div class="row ${k in binds ? "changed" : ""}"><kbd>${esc(k)}</kbd><code>${esc(v || "Будет удалён")}</code><div class="actions">${k in binds ? b("unbind:" + k, "", "RotateCcw", "plain", 'title="Отменить"') : ""}${b("edit:" + k, "", "Pencil", "plain", 'title="Редактировать"')}${v ? b("delete:" + k, "", "Trash2", "plain", 'title="Удалить"') : ""}</div></div>`,
      )
      .join("") || empty("Бинды не найдены")
  }</div>`;
}

let dragged = -1;
document.addEventListener("dragstart", (e) => {
  const item = (e.target as HTMLElement).closest<HTMLElement>("[data-move]");
  dragged = item ? Number(item.dataset.move) : -1;
  if (item) e.dataTransfer?.setData("text/plain", String(dragged));
});
document.addEventListener("dragover", (e) => {
  if (dragged >= 0 && (e.target as HTMLElement).closest(".stage"))
    e.preventDefault();
});
document.addEventListener("dragend", () => {
  dragged = -1;
});
document.addEventListener("drop", (e) => {
  const item = (e.target as HTMLElement).closest<HTMLElement>("[data-move]");
  if (!item || dragged < 0 || dragged >= stages.length) return;
  e.preventDefault();
  activeStage = Number(item.dataset.move);
  stages.splice(activeStage, 0, ...stages.splice(dragged, 1));
  dragged = -1;
  drawStages();
});
let stages: { value: string; enabled: boolean }[] = [];
let activeStage = 0;
function drawStages() {
  const html = stages
    .map(
      (s, j) => `<div class="stage" data-move="${j}" draggable="true">
 <input aria-label="Включить этап ${j + 1}" type="checkbox" data-enable="${j}" ${s.enabled ? "checked" : ""} ${stages.length === 1 ? "disabled" : ""}>
 <input type="text" aria-label="Команды этапа ${j + 1}" data-stage="${j}" value="${esc(s.value)}" placeholder="Команды этапа ${j + 1}">
 ${b("up:" + j, "", "MoveUp", "plain", j ? 'title="Выше"' : "disabled")}
 ${b("down:" + j, "", "MoveDown", "plain", j < stages.length - 1 ? 'title="Ниже"' : "disabled")}
 ${b("drop:" + j, "", "Trash2", "plain", stages.length > 1 ? 'title="Удалить"' : "disabled")}</div>`,
    )
    .join("");
  el("#stages").innerHTML = html;
  icons();
  refreshCommand();
}
function buildCommand() {
  const enabled = stages.filter((s) => s.enabled).map((s) => s.value.trim());
  if (enabled.length === 1) return enabled[0];
  if (
    !enabled.length ||
    enabled.some(
      (v) => !v || v.startsWith("~") || (v.includes('"') && v.includes(";")),
    )
  )
    return "";
  return (
    "~" +
    enabled
      .map((v) =>
        v.includes(";")
          ? "meta.exec " +
            v
              .split(";")
              .map((cmd) => '"' + cmd.trim() + '"')
              .join(" ")
          : v,
      )
      .join(";")
  );
}
function refreshCommand() {
  el("#out").textContent =
    buildCommand() ||
    "Заполните включённые этапы. Для сложного синтаксиса оставьте один этап.";
}
document.addEventListener("focusin", (ev) => {
  const t = ev.target as HTMLInputElement;
  if (t.dataset.stage !== undefined) activeStage = Number(t.dataset.stage);
});
function bindDialog(key = "") {
  const raw = bindings()[key] || "";
  stages = (
    raw.startsWith("~") && !raw.includes('"') ? raw.slice(1).split(";") : [raw]
  ).map((value) => ({ value, enabled: true }));
  activeStage = 0;
  modal(
    raw ? "Изменить бинд" : "Новый бинд",
    `<label>Клавиша или сочетание<input id="key" placeholder="f7 или [leftshift+k]" value="${esc(key)}" ${key ? "readonly" : ""}></label>
 <div class="line"><strong>Этапы по нажатию</strong>${b("stage", "Добавить этап", "Plus")}</div><div id="stages"></div>
 <p>Выберите строку и добавьте команды. Меняйте порядок перетаскиванием или стрелками. При повторном нажатии игра перейдёт к следующему включённому этапу.</p>${catalog()}<pre id="out"></pre><p id="issue"></p>`,
    b("bindok", "В очередь", "Plus", "primary"),
  );
  drawStages();
}
let selection: [string, string, boolean][] = [];
function pickSettings(view: View) {
  const rows: string[] = [];
  selection = [];
  for (const bind of [false, true]) {
    const source = bind ? view.binds : view.cfg,
      current = bind ? bindings() : values();
    for (const key of Object.keys(source)) {
      if (
        source[key] === current[key] ||
        (!bind && (!Object.hasOwn(fields, key) || !Object.hasOwn(current, key)))
      )
        continue;
      const n = selection.push([key, source[key], bind]) - 1;
      rows.push(
        `<label class="choice"><input type="checkbox" data-choice="${n}"><span>${esc(bind ? "bind " + key : fields[key][0])}<small>${esc(current[key] ?? "—")} → ${esc(source[key])}</small></span></label>`,
      );
    }
  }
  modal(
    "Перенос из профиля",
    rows.join("") || empty("Нет отличающихся параметров для переноса"),
    b(
      "picked",
      "Добавить в очередь",
      "Plus",
      "primary",
      rows.length ? "" : "disabled",
    ),
  );
}
type Favorites = { current: string | null; backups: string[] };
let favorites: Favorites | undefined;
function favoriteView() {
  if (!favorites) return b("favlist", "Избранные серверы", "Server");
  return `<div class="block"><h3>Избранные серверы</h3><p>Копии favorites.cfg хранятся отдельно от профилей на этом ПК.</p><div class="wrap">${b("favlist", "Обновить", "RefreshCw")}${b("favbackup", "Создать копию", "Save", "", favorites.current ? "" : "disabled")}</div>${favorites.backups.map((id) => `<div class="row"><span>${date(+id.slice(0, 13))} · ${esc(id.slice(14, 22))}</span>${id.slice(14) === favorites?.current ? "Совпадает с игрой" : b("favask:" + id, "Вернуть", "RotateCcw")}</div>`).join("")}</div>`;
}
function profiles() {
  return `${favoriteView()}<p>Профили включают client.cfg и keys.cfg. Перед записью создаётся полная копия обоих файлов.</p><div class="panel">${data.profiles.map((p) => `<div class="row"><div>${esc(p.name)}<small>${date(+p.id)} · ${p.revision === data.view.revision ? "Совпадает с игрой" : esc(p.id)}</small></div>${`<div class="wrap">${b("compare:" + p.id, "Оба файла", "ArrowRight")}${b("cfgonly:" + p.id, "Настройки")}${b("bindonly:" + p.id, "Бинды")}${b("pick:" + p.id, "Выбрать")} ${b("archive:" + p.id, "В архив", "FolderOpen", "plain")}</div>`}</div>`).join("") || empty("Сохраните первый профиль с текущими настройками и биндами.")}</div><h3>Архив · ${data.archive.length}</h3>${data.archive.map((p) => `<div class="row"><strong>${esc(p.name)}</strong>${b("unarchive:" + p.id, "Вернуть", "RotateCcw")}</div>`).join("")}<p class="path">${esc(data.base)}</p>`;
}
function review(view?: View) {
  const diff = (a: Values, c: Values, bind = false) =>
    Array.from(new Set([...Object.keys(a), ...Object.keys(c)]))
      .filter((k) => a[k] !== c[k])
      .map(
        (k) =>
          `<div class="diff"><strong>${esc(bind ? "bind " + k : (fields[k]?.[0] ?? k))}</strong><span>${nice(a[k])}</span>${i("ArrowRight")}<em>${nice(c[k])}</em></div>`,
      )
      .join("");
  const html =
    diff(data.view.cfg, view?.cfg ?? values()) +
    diff(data.view.binds, view?.binds ?? bindings(), true);
  modal(
    view ? "Восстановление профиля" : "Проверка изменений",
    `<p>${view ? (scope === "both" ? "Заменим оба файла." : scope === "cfgonly" ? "Заменим только client.cfg." : "Заменим только keys.cfg.") + " Несохранённые правки будут сброшены." : "Перед записью сохраним оба файла в профилях."}</p>${html || empty("Значения совпадают")}${data.stats.blocked ? `<p class="warn">Закройте ${esc(data.stats.blocked)} и повторите проверку.</p>` : ""}`,
    b(
      "apply",
      view ? "Восстановить" : "Применить",
      "Check",
      "primary",
      !html || data.stats.blocked ? "disabled" : "",
    ),
  );
}
function clear() {
  cfg = {};
  binds = {};
  restore = "";
}
async function refresh() {
  data = await invoke<Data>("load");
  clear();
  render();
}
async function action(act: string) {
  const [a, ...rest] = act.split(":"),
    k = rest.join(":");
  switch (a) {
    case "go":
      page = +k;
      tab = 0;
      search = "";
      articles.scrollTop = 0;
      render();
      el<HTMLButtonElement>("nav .active").focus();
      break;
    case "tab":
      tab = +k;
      body();
      el<HTMLButtonElement>(".tabs .selected").focus();
      break;
    case "comfort":
      bulk({ "client.headbob": "False", "client.clampscreenshake": "True" });
      toast("Параметры камеры добавлены в очередь");
      break;
    case "vegetation":
      bulk({
        "grass.quality": "0",
        "grass.distance": "0",
        "grass.displacement": "False",
      });
      toast("Настройки травы добавлены в очередь");
      break;
    case "pick":
      pickSettings(await invoke<View>("preview", { id: k }));
      break;
    case "picked": {
      const chosen = dialog.querySelectorAll<HTMLInputElement>(
        "[data-choice]:checked",
      );
      if (!chosen.length) {
        toast("Отметьте хотя бы один параметр");
        break;
      }
      for (const row of chosen) queue(...selection[Number(row.dataset.choice)]);
      dialog.close();
      footer();
      toast("Добавлено в очередь · " + chosen.length);
      break;
    }
    case "favask":
      modal(
        "Вернуть избранные серверы?",
        "<p>Только favorites.cfg. Если файл существует, перед заменой сохраним его отдельную копию.</p>",
        b("favrestore:" + k, "Вернуть", "RotateCcw", "primary"),
      );
      break;
    case "favlist":
    case "favbackup":
    case "favrestore":
      favorites = await invoke<Favorites>("favorites", {
        op: a.slice(3),
        expected: favorites?.current ?? null,
        id: k || null,
      });
      if (dialog.open) dialog.close();
      body();
      if (a !== "favlist")
        toast(
          a === "favbackup" ? "Избранное сохранено" : "Список восстановлен",
        );
      break;
    case "archive":
    case "unarchive": {
      const undo = a === "unarchive";
      const src = undo ? data.archive : data.profiles;
      const moved = src.find((p) => p.id === k);
      if (!moved) break;
      data.profiles = await invoke("archive_profile", { id: k, undo });
      data.archive = undo
        ? data.archive.filter((p) => p.id !== k)
        : [moved, ...data.archive];
      body();
      toast(
        undo
          ? "Профиль восстановлен"
          : "Профиль в архиве. Его можно вернуть внизу списка.",
      );
      break;
    }
    case "report":
      bulk(reportGraphics(Number(k), data.build));
      toast("Графика из отчёта добавлена в очередь");
      break;
    case "run":
      if (count())
        throw Error("Сначала примените или сбросьте изменения в очереди");
      await extraAction(a, k, body, data);
      break;
    case "preset":
      bulk(preset(+k));
      toast("Пресет добавлен в очередь. Проверьте изменения перед записью.");
      break;
    case "aim": {
      const vals: Values = {
        "client.crosshair": "True",
        "crosshair.style": k === "0" ? "1" : k === "3" ? "2" : "0",
        "crosshair.dot_size": ["4", "0", "3", "0", "2", "4"][+k],
        "crosshair.line_length": ["0", "7", "9", "8", "4", "5"][+k],
        "crosshair.line_thickness": ["1", "1", "2", "2", "1", "2"][+k],
        "crosshair.line_gap": ["0", "4", "5", "3", "2", "6"][+k],
        "crosshair.outline": k === "2" ? "True" : "False",
        "crosshair.fill_color": [
          "#74FF65",
          "#FFFFFF",
          "#FFDD34",
          "#F9F9FA",
          "#35FFEE",
          "#FF3948",
        ][+k],
        "crosshair.fill_opacity": "1",
      };
      bulk(vals);
      break;
    }
    case "undo":
    case "unbind":
      delete (a === "undo" ? cfg : binds)[k];
      body();
      footer();
      break;
    case "close":
      dialog.close();
      break;
    case "reset":
      clear();
      render();
      break;
    case "refresh":
      if (data && count())
        modal(
          "Перечитать файлы?",
          "<p>Правки в очереди будут сброшены.</p>",
          b("reload", "Обновить", "RefreshCw", "primary"),
        );
      else await refresh();
      break;
    case "openrecovery":
      modal(
        "Восстановить недостающие файлы?",
        "<p>Создадим отсутствующие client.cfg и keys.cfg из выбранной копии. Существующие файлы останутся на месте.</p>",
        b("recover:" + k, "Создать файлы", "Check", "primary"),
      );
      break;
    case "recover": {
      const files = await invoke<string[]>("recover", { id: k });
      dialog.close();
      toast("Созданы " + files.join(", "));
      await refresh();
      break;
    }
    case "reload":
      await refresh();
      dialog.close();
      break;
    case "review":
      restore = "";
      data.stats = await invoke<Stats>("monitor");
      footer();
      review();
      break;
    case "apply":
      data = await invoke<Data>("apply", {
        ...args(),
        restore: restore || null,
        scope,
      });
      clear();
      dialog.close();
      render();
      toast("Запись проверена. Исходные файлы сохранены в профилях.");
      break;
    case "save":
      modal(
        "Сохранить профиль",
        `<p>Включает правки в очереди. Игровые файлы останутся без изменений.</p><input aria-label="Название профиля" id="name" maxlength="64" placeholder="Название профиля" autofocus>`,
        b("store", "Сохранить", "Save", "primary"),
      );
      break;
    case "store":
      data.profiles = await invoke("save", {
        ...args(),
        name: input("#name").value.trim(),
      });
      dialog.close();
      render();
      toast("Профиль сохранён");
      break;
    case "cfgonly":
    case "bindonly":
    case "compare":
      scope = a === "compare" ? "both" : a;
      restore = k;
      data.stats = await invoke<Stats>("monitor");
      {
        const v = await invoke<View>("preview", { id: k });
        if (scope === "cfgonly") v.binds = data.view.binds;
        if (scope === "bindonly") v.cfg = data.view.cfg;
        review(v);
      }
      break;
    case "launch":
      if (count())
        modal(
          "Запустить без изменений?",
          "<p>Правки останутся в очереди до закрытия приложения.</p>",
          b("start", "Запустить", "Play", "primary"),
        );
      else await invoke("launch");
      break;
    case "start":
      dialog.close();
      await invoke("launch");
      break;
    case "newbind":
      bindDialog();
      break;
    case "edit":
      bindDialog(k);
      break;
    case "stage":
      activeStage = stages.length;
      stages.push({ value: "", enabled: true });
      drawStages();
      input(`[data-stage="${activeStage}"]`).focus();
      break;
    case "drop":
      stages.splice(+k, 1);
      if (!stages.some((s) => s.enabled)) stages[0].enabled = true;
      activeStage = 0;
      drawStages();
      break;
    case "up":
    case "down": {
      const j = +k + (a === "up" ? -1 : 1);
      [stages[j], stages[+k]] = [stages[+k], stages[j]];
      activeStage = j;
      drawStages();
      break;
    }
    case "add": {
      const cmd = stages[activeStage];
      cmd.value = [cmd.value.trim().replace(/;+$/, ""), library[k]]
        .filter(Boolean)
        .join(";");
      drawStages();
      break;
    }
    case "delete":
      queue(k, "", true);
      body();
      footer();
      break;
    case "bindok": {
      const key = input("#key").value.trim().toLowerCase(),
        v = buildCommand();
      if (
        !/^([a-z0-9_]+|\[[a-z0-9_]+(\+[a-z0-9_]+)+\])$/.test(key) ||
        key in Object.prototype ||
        key.length > 96 ||
        !v ||
        /[\r\n\t]/.test(v) ||
        v.length > 8192
      ) {
        el("#issue").textContent =
          "Проверьте клавишу и введите команды в одну строку.";
        return;
      }
      if (!input("#key").readOnly && bindings()[key]) {
        el("#issue").textContent =
          "Клавиша уже назначена. Откройте её в списке для редактирования.";
        return;
      }
      queue(key, v, true);
      dialog.close();
      body();
      footer();
      break;
    }
    case "photo":
      input("#photo").click();
      break;
    case "getart":
      await copyArt();
      break;
    case "import":
      input("#import").click();
      break;
    case "copy":
      await copy(k);
      break;
    default:
      await extraAction(a, k, body, data);
  }
}
document.addEventListener("click", async (ev) => {
  const control = (ev.target as HTMLElement).closest<HTMLButtonElement>(
    "[data-act]",
  );
  if (!control || busy) return;
  busy = true;
  try {
    await action(control.dataset.act!);
  } catch (e) {
    if (dialog.open) dialog.close();
    toast(e);
  } finally {
    busy = false;
  }
});
document.addEventListener("input", (ev) => {
  const t = ev.target as HTMLInputElement;
  if (t.id === "backdrop") {
    backdrop = +t.value;
    landscape(el<HTMLCanvasElement>(".sight canvas"), backdrop);
    return;
  }
  if (t.id === "movement") {
    moving = t.checked;
    el("#target").innerHTML = crosshair(values(), moving);
    return;
  }
  if (t.dataset.stage !== undefined) {
    stages[Number(t.dataset.stage)].value = t.value;
    refreshCommand();
    return;
  }
  if (t.dataset.enable !== undefined) {
    const s = stages[Number(t.dataset.enable)];
    s.enabled = t.checked;
    if (!stages.some((s) => s.enabled)) s.enabled = t.checked = true;
    refreshCommand();
    return;
  }
  if (t.type === "search" && t.closest("header")) {
    search = t.value.trim();
    articles.scrollTop = 0;
    body();
    return;
  }
  if (t.dataset.tool) {
    updateTools();
    return;
  }
  const k = t.dataset.key ?? t.dataset.num;
  if (!k) return;
  const row = t.closest(".row")!;
  if (
    t.type === "number" &&
    (!t.value ||
      !t.validity.valid ||
      (fields[k][3] === 1 && !Number.isInteger(+t.value)))
  )
    return;
  const v =
    t.type === "checkbox"
      ? t.checked
        ? "True"
        : "False"
      : t.type === "color"
        ? t.value.toUpperCase()
        : String(+t.value);
  queue(k, v);
  row.classList.toggle("changed", k in cfg);
  const range = row.querySelector<HTMLInputElement>("input[type=range]");
  if (range) {
    if (t !== range) range.value = v;
    else row.querySelector<HTMLInputElement>("input[type=number]")!.value = v;
    range.style.setProperty(
      "--pct",
      ((+range.value - Number(range.min)) * 100) /
        (+range.max - Number(range.min)) +
        "%",
    );
  }
  if (page === 3) el("#target").innerHTML = crosshair(values(), moving);
  footer();
});
document.addEventListener("change", (ev) => {
  const t = ev.target as HTMLInputElement,
    k = t.dataset.num;
  if (k) t.value = cfg[k] ?? data.view.cfg[k];
});
setInterval(async () => {
  if (!data || busy || dialog.open) return;
  try {
    const stats = await invoke<Stats>("monitor");
    const changed = data.stats.blocked !== stats.blocked;
    data.stats = stats;
    if (page === 5) {
      el("#stats").innerHTML = statsHtml(stats);
      icons();
    }
    if (changed) footer();
  } catch {
    /* Next poll retries. */
  }
}, 4000);
refresh().catch(async (e) => {
  articles.innerHTML = `<h2>Конфиги недоступны</h2><p>${esc(e)}</p>${b("refresh", "Повторить")}`;
  try {
    const options = await invoke<Data["profiles"]>("recovery_options");
    if (options.length && !data)
      articles.insertAdjacentHTML(
        "beforeend",
        `<h3>Восстановить отсутствующие файлы</h3>${options.map((p) => `<div class="row"><span>${esc(p.name)} · ${date(+p.id)}</span>${b("openrecovery:" + p.id, "Выбрать")}</div>`).join("")}`,
      );
  } catch (e) {
    toast(e);
  }
});
