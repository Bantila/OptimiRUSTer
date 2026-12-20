import { button as b, esc, type Values } from "./ui";
const commands: Record<string, Values> = {
  Движение: {
    Бег: "forward;sprint",
    Автоплавание: "forward;sprint;jump",
    "Прыжок с бегом": "+forward;+sprint;+jump",
    "Прыжок с приседом": "+jump;+duck",
    "Взгляд в сторону": "+altlook",
    "Сесть на место 1": "swaptoseat 0",
    Присесть: "+duck",
    Компас: "+compass",
  },
  Действия: {
    "Боевой лог": "consoletoggle;combatlog",
    "Непрерывная атака": "attack",
    "Атака в приседе": "attack;duck",
    "Сборка мусора": "gc.collect",
    Бинт: "craft.add -2072273936 1",
    Шприц: "craft.add syringe.medical 1",
    Инвентарь: "inventory.toggle",
    "Переключить пояс": "inventory.swaphotbar",
    "Осмотр предмета": "inventory.examineheld",
    "Быстрый перенос": "+hoverloot",
    "Перенос и ПКМ": "+buttons.hoverloot;+buttons.attack2",
    "Режим огня": "+firemode",
    "Подсветка при прицеливании": "+lighttoggle;+attack2",
    Фонарь: "lighttoggle",
    "Карта с фокусом": "+map;+focusmap",
    Перезарядка: "+reload",
    "Респавн через смерть": "kill",
  },
  "Обзор и звук": {
    Голос: "+voice",
    Чат: "chat.open",
    Жесты: "+gestures",
    Метка: "+ping",
    Пожаловаться: "openreport",
    "Цикл поля зрения": "~graphics.fov 70;graphics.fov 80;graphics.fov 90",
    "Приближение ПКМ":
      '+attack2;+meta.if_true "graphics.fov 70";+meta.if_false "graphics.fov 90"',
    "Приближение Alt":
      '+altlook;+meta.if_true "graphics.fov 70";+meta.if_false "graphics.fov 90"',
    "Приближение при удержании":
      '+meta.if_true "graphics.fov 70";+meta.if_false "graphics.fov 90"',
    "Смена руки":
      "~graphics.vm_horizontal_flip 1;graphics.vm_horizontal_flip 0",
    "Скрыть рисунки": "~global.censorsigns 1;global.censorsigns 0",
    "Голоса тише или громче": "~audio.voices 1;audio.voices 3",
    "Отключить голоса": "~audio.voices 0;audio.voices 1",
    "Звук игры": "~audio.game 0;audio.game 1",
    "Чат на экране": "~graphics.chat 0;graphics.chat 1",
    "Громкость музыки": "~audio.musicvolume 0;audio.musicvolume 1",
    "Радиус взаимодействия": "~client.lookatradius 0.1;client.lookatradius 0.2",
    "Статистика FPS": "~global.perf 0;global.perf 4",
  },
  "Свой сервер · нужны права администратора": {
    "Свободный полёт": "noclip",
    "Удалить объект под прицелом": "ent kill",
    Камера: "debugcamera",
    "Владелец объекта": "ent who",
    Неуязвимость: "~god true;god false",
    "Восстановить здоровье": "heal 100",
    "Полдень или серверное время": "~admintime 12;admintime -1",
    "К объекту под прицелом": "teleportlos",
    "К метке на карте": "teleport2marker",
    "Восстановить показатели": "refillvitals",
  },
};
export const library: Values = Object.assign({}, ...Object.values(commands));
export function catalog() {
  return `<input id="find-template" placeholder="Поиск по ${Object.keys(library).length} командам" type="text"><div id="templates">${Object.entries(
    commands,
  )
    .map(
      ([name, map]) =>
        `<details ${name === "Движение" ? "open" : ""}><summary>${name} · ${Object.keys(map).length}</summary><div class="wrap">${Object.entries(
          map,
        )
          .map(([label, v]) =>
            b("add:" + label, label, "", "", `title="${esc(v)}"`),
          )
          .join("")}</div></details>`,
    )
    .join("")}</div>`;
}
document.addEventListener("input", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id !== "find-template") return;
  document
    .querySelectorAll<HTMLDetailsElement>("#templates details")
    .forEach((section) => {
      let count = 0;
      section.querySelectorAll("button").forEach((btn) => {
        btn.hidden = !((btn.textContent || "") + btn.title)
          .toLowerCase()
          .includes(t.value.toLowerCase());
        if (!btn.hidden) count++;
      });
      section.hidden = count === 0;
      section.open =
        (!!t.value && !!count) ||
        (!t.value && section === section.parentElement?.firstElementChild);
    });
});
const keyboardRows = [
  "escape f1 f2 f3 f4 f5 f6 f7 f8 f9 f10 f11 f12",
  "backquote 1 2 3 4 5 6 7 8 9 0 minus equals backspace",
  "tab q w e r t y u i o p leftbracket rightbracket",
  "capslock a s d f g h j k l semicolon quote enter",
  "leftshift z x c v b n m comma period slash rightshift",
  "leftctrl leftalt space rightalt rightctrl leftarrow uparrow downarrow rightarrow",
  "mouse0 mouse1 mouse2 mouse3 mouse4 mousewheelup mousewheeldown",
];
const labels: Values = {
  escape: "Esc",
  backquote: "~",
  backspace: "⌫",
  minus: "-",
  equals: "=",
  leftbracket: "[",
  rightbracket: "]",
  capslock: "Caps",
  semicolon: ";",
  quote: "'",
  leftshift: "Shift",
  rightshift: "RShift",
  comma: ",",
  period: ".",
  slash: "/",
  leftctrl: "Ctrl",
  leftalt: "Alt",
  space: "Пробел",
  rightalt: "RAlt",
  rightctrl: "RCtrl",
  leftarrow: "←",
  uparrow: "↑",
  downarrow: "↓",
  rightarrow: "→",
  mouse0: "ЛКМ",
  mouse1: "ПКМ",
  mouse2: "СКМ",
  mousewheelup: "Колесо ↑",
  mousewheeldown: "Колесо ↓",
};
export function keyboard(all: Values, edits: Values) {
  return `<details class="keyboard" open><summary>Клавиатура и мышь · подсвечены занятые клавиши</summary>${keyboardRows
    .map(
      (row) =>
        `<div>${row
          .split(" ")
          .map((k) =>
            b(
              "edit:" + k,
              labels[k] || k.toUpperCase(),
              "",
              k in edits ? "pending" : all[k] ? "bound" : "",
              `title="${esc(all[k] || k)}"`,
            ),
          )
          .join("")}</div>`,
    )
    .join("")}</details>`;
}
