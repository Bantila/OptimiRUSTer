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
import type { ReactNode } from "react";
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
  ["Твики Windows", SlidersHorizontal],
] as const;
const sections = [
  ["Игра", [0, 1, 2, 3, 4]],
  ["Производительность", [12, 14, 5, 6]],
  ["Помощники", [9, 7, 8, 10, 11]],
] as const;
const prefs = (key: string, value: string) => {
  localStorage.setItem("optimi." + key, value);
  document.documentElement.dataset[key] = value;
};
for (const key of ["accent", "density", "rail", "scale"])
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
export function Shell({
  page,
  d,
  search,
  setSearch,
  n,
  block,
  children,
  act,
}: {
  page: number;
  d: Data;
  search: string;
  setSearch: (s: string) => void;
  n: number;
  block: string | null;
  children: ReactNode;
  act: (action: string) => void;
}) {
  const [label] = routes[page];
  return (
    <div
      className="shell"
      onClick={(e) => {
        const action = (e.target as Element).closest<HTMLElement>("[data-act]")
          ?.dataset.act;
        if (action) act(action);
      }}
    >
      <aside>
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
      </aside>
      <main>
        <header>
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
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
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
        </header>
        <article key={page}>{children}</article>
        <footer>
          {" "}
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
        </footer>
      </main>
    </div>
  );
}
export function Preferences() {
  return (
    <>
      <Card className="sheet">
        <h2>Оформление</h2>
        <label>
          Масштаб интерфейса
          <select
            id="uiScale"
            defaultValue={document.documentElement.dataset.scale || "100"}
            onChange={(e) => prefs("scale", e.target.value)}
          >
            {[90, 100, 110].map((n) => (
              <option key={n} value={n}>
                {n} %
              </option>
            ))}
          </select>
        </label>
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
        <h2>OptimiRUSTer 0.3.0</h2>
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
