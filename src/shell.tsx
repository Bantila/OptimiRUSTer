import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";
import {
  Monitor,
  SlidersHorizontal,
  Keyboard,
  Crosshair,
  Layers,
  Cpu,
  Activity,
  Cctv,
  Server,
  Wrench,
  ChartNoAxesCombined,
  Pencil,
  Settings2,
  Play,
  RotateCcw,
  Check,
  Save,
  Search,
  RefreshCw,
  ShieldCheck,
  Info,
  PanelLeft,
  Gauge,
  ChevronRight,
  Shapes,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { HomeTools, SystemTools } from "./workshop";
import type { Data } from "./ui";
import "./theme.css";
const routes = [
  ["Графика", Monitor],
  ["Твики", SlidersHorizontal],
  ["Бинды", Keyboard],
  ["Прицел", Crosshair],
  ["Профили", Layers],
  ["Мой ПК", Cpu],
  ["Бенчмарк", Activity],
  ["Камеры CCTV", Cctv],
  ["Сервер", Server],
  ["Инструменты", Wrench],
  ["Игроки", ChartNoAxesCombined],
  ["Эскиз тату", Pencil],
  ["Оптимизация", Gauge],
  ["Приложение", Settings2],
] as const;
const sections = [
  ["Игра", [0, 1, 2, 3, 4]],
  ["Производительность", [12, 5, 6]],
  ["Помощники", [9, 7, 8, 10, 11]],
] as const;
const init = (where: string) => createRoot(document.querySelector(where)!);
const sidebar = init("aside"),
  top = init("header"),
  bottom = init("footer");
const prefs = (key: string, value: string) => {
  localStorage.setItem("optimi." + key, value);
  document.documentElement.dataset[key] = value;
};
for (const key of ["accent", "density", "rail"])
  document.documentElement.dataset[key] =
    localStorage.getItem("optimi." + key) ?? "";
function Route({ id, page }: { id: number; page: number }) {
  const [title, Icon] = routes[id];
  return (
    <Button
      variant="ghost"
      aria-label={title}
      title={title}
      data-act={"go:" + id}
      className={id === page ? "active" : ""}
      aria-current={page === id ? "page" : undefined}
    >
      <Icon aria-hidden />
      <span>{title}</span>
    </Button>
  );
}
export function chrome(page: number, d: Data, search: string) {
  const [label] = routes[page];
  flushSync(() => {
    sidebar.render(
      <>
        <div className="brand">
          <Shapes aria-hidden />
          <span>
            Optimi<b>RUST</b>er
          </span>
        </div>
        <nav aria-label="Разделы">
          {sections.map(([name, ids]) => (
            <section key={name}>
              <h5>{name}</h5>
              {ids.map((id) => (
                <Route key={id} id={id} page={page} />
              ))}
            </section>
          ))}
          <Route id={13} page={page} />
        </nav>
        <div className="bottom">
          <div title={d.dir} className="game">
            <span className="dot" />
            Rust <small>{d.build}</small>
          </div>
          <Button
            data-act="launch"
            aria-label="Запустить Rust"
            className="launch"
          >
            <Play fill="currentColor" />
            <span>Запустить Rust</span>
          </Button>
        </div>
      </>,
    );
    top.render(
      <>
        <div className="titleGroup">
          <Button
            className="plain square"
            size="icon"
            aria-label="Свернуть или развернуть меню"
            onClick={() =>
              prefs(
                "rail",
                document.documentElement.dataset.rail === "mini"
                  ? "full"
                  : "mini",
              )
            }
          >
            <PanelLeft />
          </Button>
          <h1>{label}</h1>
        </div>
        <div className="actions">
          {[0, 1, 2, 7].includes(page) && (
            <label className="search">
              <Search />
              <input
                key={page}
                type="search"
                placeholder="Поиск"
                aria-label="Поиск"
                defaultValue={search}
              />
            </label>
          )}
          <Button
            data-act="refresh"
            variant="outline"
            aria-label="Обновить"
            title="Перечитать файлы"
            className="square"
            size="icon"
          >
            <RefreshCw />
          </Button>
          {page <= 4 && (
            <Button
              data-act="save"
              aria-label="Сохранить профиль"
              variant="outline"
            >
              <Save />
              <span>Сохранить профиль</span>
            </Button>
          )}
        </div>
      </>,
    );
  });
}
export function status(n: number, block: string | null) {
  flushSync(() =>
    bottom.render(
      <>
        <div className={"status " + (block ? "warn" : "")} role="status">
          {block ? <Info /> : <ShieldCheck />}
          {block
            ? "Запись недоступна · " + block
            : n
              ? "Изменений в очереди · " + n
              : "Настройки совпадают с файлами"}
        </div>
        <div className="actions">
          <Button
            data-act="reset"
            variant="ghost"
            className="plain"
            disabled={!n}
          >
            <RotateCcw />
            Сбросить
          </Button>
          <Button className="primary" data-act="review" disabled={!n}>
            <Check />
            Проверить и применить
          </Button>
        </div>
      </>,
    ),
  );
}
function Preferences() {
  return (
    <>
      <Card className="sheet">
        <h2>Оформление</h2>
        <label>
          Цвет элементов управления
          <select
            defaultValue={document.documentElement.dataset.accent}
            onChange={(e) => prefs("accent", e.target.value)}
          >
            <option value="">Медь</option>
            <option value="iris">Ирис</option>
            <option value="mint">Мята</option>
          </select>
        </label>
        <label>
          Высота строк
          <select
            defaultValue={document.documentElement.dataset.density}
            onChange={(e) => prefs("density", e.target.value)}
          >
            <option value="">Обычная</option>
            <option value="compact">Компактная</option>
          </select>
        </label>
        <label>
          Боковая панель
          <select
            defaultValue={document.documentElement.dataset.rail}
            onChange={(e) => prefs("rail", e.target.value)}
          >
            <option value="full">С названиями</option>
            <option value="mini">Только значки</option>
          </select>
        </label>
      </Card>
      <Card className="sheet">
        <h2>OptimiRUSTer 0.2.0</h2>
        <p>
          Профили и отчёты остаются на этом ПК. Внешние справочники открываются
          в браузере по нажатию. Лицензия MIT.
        </p>
        <Button data-act="go:4" variant="outline">
          Мои профили
          <ChevronRight />
        </Button>
      </Card>
    </>
  );
}
let panel: Root | undefined;
export function clearPanel() {
  panel?.unmount();
  panel = undefined;
}
export function mountPanel(page: number, data: Data) {
  const slot = document.getElementById("workshop");
  if (!slot) return;
  const root = (panel = createRoot(slot));
  flushSync(() =>
    root.render(
      page === 13 ? (
        <Preferences />
      ) : page === 12 ? (
        <SystemTools data={data} />
      ) : (
        <HomeTools />
      ),
    ),
  );
}
