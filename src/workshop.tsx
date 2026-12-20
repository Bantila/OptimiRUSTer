import { useEffect, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Activity,
  BookOpen,
  Book,
  Calculator,
  Wallet,
  Sprout,
  Boxes,
  Zap,
  ChartColumn,
  Expand,
  Shield,
  Feather,
  ArrowUpRight,
  ChevronRight,
  ArrowLeft,
  Palette,
  Mouse,
  Network,
  HardDrive,
  Cpu,
  MonitorCog,
  Gamepad2,
  Rocket,
  Eye,
  type LucideIcon,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { toast, type Data } from "./ui";

type Item = [string, string, string, LucideIcon];
const tools: Item[] = [
  ["screen", "Растяг экрана", "Режим монитора и возврат", Expand],
  [
    "discord",
    "Discord и Zapret",
    "Проверить процессы и открыть инструкцию",
    Shield,
  ],
  ["art", "Татуировщик", "Эскиз, палитра и PNG", Feather],
  [
    "calc1",
    "Калькулятор рейдов",
    "Двери, стены и расход взрывчатки",
    Calculator,
  ],
  ["cost", "Стоимость инвентаря", "Оценка предметов по своим ценам", Wallet],
  ["calc2", "Скрещивание растений", "Гены и возможные комбинации", Sprout],
  ["calc0", "Цвет и яркость", "Сравнение на снимке", Palette],
  ["dpi", "Мышь и пропорции", "Пересчёт DPI и разрешения", Mouse],
  ["wiki", "Официальная вики", "wiki.facepunch.com", BookOpen],
  ["fan", "Фанатская вики", "rust.wiki", Book],
  ["maps", "3D-карта и монументы", "rust.wiki/map-3d", Boxes],
  ["wire", "Конструктор электросхем", "rustrician.io", Zap],
  ["wipes", "Вайпы и онлайн", "just-wiped.net", Activity],
  ["servers", "Статистика серверов", "battlemetrics.com", ChartColumn],
];
const windows: Item[] = [
  ["storage", "Очистка диска", "Временные файлы и контроль памяти", HardDrive],
  ["startup", "Автозагрузка", "Приложения при входе", Rocket],
  ["effects", "Визуальные эффекты", "Анимации и прозрачность", Eye],
  ["network", "Состояние сети", "Сетевые параметры", Network],
  ["gpu", "Графика Windows", "Выбор GPU для приложения", MonitorCog],
  ["game", "Игровой режим", "Приоритет игровых задач", Gamepad2],
];
const external = new Set([
  "wiki",
  "fan",
  "wipes",
  "maps",
  "wire",
  "servers",
  "zapret",
  ...windows.map((t) => t[0]),
]);
function open(id: string) {
  invoke("open_tool", { id }).catch(toast);
}
function Tiles({
  list,
  onPick,
}: {
  list: Item[];
  onPick: (id: string) => void;
}) {
  return (
    <div className="tiles">
      {list.map(([id, name, sub, Icon]) => (
        <Button
          variant="ghost"
          key={id}
          className="tile"
          data-tool-id={id}
          onClick={() => (external.has(id) ? open(id) : onPick(id))}
        >
          <span className="glyph">
            <Icon />
          </span>
          <span className="tileText">
            <strong>{name}</strong>
            <small>{sub}</small>
          </span>
          {external.has(id) ? (
            <ArrowUpRight aria-label="Внешняя ссылка" />
          ) : (
            <ChevronRight />
          )}
        </Button>
      ))}
    </div>
  );
}
function Inventory() {
  const [raw, set] = useState(localStorage.getItem("inventoryDraft") ?? "");
  const [inventory, update] = useState<[string, number][]>([]);
  const [problem, fail] = useState("");
  async function load(f?: File) {
    if (!f) return;
    update([]);
    fail("");
    try {
      if (f.size > 8000000) throw Error("Файл больше 8 МБ");
      const doc = JSON.parse(await f.text());
      if (
        !Array.isArray(doc.assets) ||
        !Array.isArray(doc.descriptions) ||
        doc.assets.length > 10000 ||
        doc.descriptions.length > 10000
      )
        throw Error(
          "Нужен JSON с массивами assets и descriptions, до 10 000 записей",
        );
      if (doc.more_items)
        throw Error("Файл неполный. Для расчёта нужен весь список.");
      const names = new Map<string, string>();
      for (const row of doc.descriptions) {
        const name = row.market_hash_name || row.name;
        if (
          String(row.appid) === "252490" &&
          typeof name === "string" &&
          name.length <= 160 &&
          name.trim() &&
          !/[;\r\n]/.test(name)
        )
          names.set(row.classid + ":" + row.instanceid, name.trim());
      }
      const totals = new Map<string, number>(),
        seen = new Set<string>();
      for (const asset of doc.assets) {
        const name = names.get(asset.classid + ":" + asset.instanceid);
        if (
          !name ||
          String(asset.appid) !== "252490" ||
          !/^\d+$/.test(asset.assetid) ||
          seen.has(String(asset.assetid)) ||
          !/^\d{1,5}$/.test(asset.amount) ||
          +asset.amount === 0
        )
          throw Error(
            "Есть дубликаты или предметы без корректного описания Rust",
          );
        seen.add(String(asset.assetid));
        totals.set(name, (totals.get(name) ?? 0) + Number(asset.amount));
      }
      if (!totals.size) throw Error("В инвентаре нет предметов");
      update([...totals]);
    } catch (error) {
      fail(String(error));
    }
  }
  const lines = raw
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  const items = lines.map((line) => {
    const [name, n, p, ...rest] = line.split(";").map((x) => x.trim());
    if (
      !name ||
      !/^\d{1,5}$/.test(n) ||
      +n < 1 ||
      !/^\d{1,7}([.,]\d{1,2})?$/.test(p) ||
      rest.length
    )
      return null;
    return {
      name,
      n: +n,
      sum: Math.round(Number(p.replace(",", ".")) * 100) * Number(n),
    };
  });
  const bad = items.findIndex((i) => !i);
  const prices = new Map(
    items.flatMap((item) =>
      item ? [[item.name, item.sum / item.n] as const] : [],
    ),
  );
  const missing = inventory.filter(([name]) => !prices.has(name));
  const estimate = inventory.reduce(
    (total, [name, n]) => total + n * (prices.get(name) ?? 0),
    0,
  );
  return (
    <>
      <label>
        Предметы, количество и цена в рублях через точку с запятой
        <textarea
          id="prices"
          maxLength={20000}
          rows={6}
          placeholder={"Куртка;2;35,50\nМаска;1;120"}
          value={raw}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div role="status">
        {bad >= 0 ? (
          "Проверьте строку " + (bad + 1)
        ) : !items.length ? (
          "Вставьте по одной позиции в строке."
        ) : (
          <strong>
            {items.reduce((s, i) => s + i!.n, 0)} шт. ·{" "}
            {(items.reduce((s, i) => s + i!.sum, 0) / 100).toLocaleString(
              "ru-RU",
              { minimumFractionDigits: 2 },
            )}{" "}
            ₽
          </strong>
        )}
      </div>
      <p>Без рыночных комиссий. Цены не запрашиваются в Steam.</p>
      <label>
        Инвентарь Rust из локального JSON
        <input
          id="inventory"
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            void load(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      <small>
        Загрузите файл с assets и descriptions. Количества возьмём из файла,
        цену за единицу — из последней строки выше с тем же названием. Данные
        файла не сохраняются.
      </small>
      {problem && <div role="alert">{problem}</div>}
      {inventory.length > 0 && bad < 0 && (
        <div id="valuation" role="status">
          <strong>
            {missing.length ? "Частичная оценка" : "Оценка инвентаря"} ·{" "}
            {(estimate / 100).toFixed(2)} ₽
          </strong>
          <p>
            Разных предметов · {inventory.length}. Нет цены · {missing.length}
          </p>
          {missing.slice(0, 20).map(([name, n]) => (
            <p key={name}>
              {name} × {n}
            </p>
          ))}
        </div>
      )}
      <Button
        disabled={bad >= 0}
        onClick={() => {
          localStorage.setItem("inventoryDraft", raw);
          toast("Список сохранён на ПК");
        }}
      >
        Сохранить список
      </Button>
    </>
  );
}
type Mode = number[];
type Screen = {
  current: Mode;
  modes: Mode[];
  original: Mode | null;
  remaining: number | null;
};
const mode = (m: Mode) => m[0] + " × " + m[1] + " · " + m[2] + " Гц";
function Display() {
  const [info, set] = useState<Screen>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [choice, choose] = useState(0);
  const load = () =>
    invoke<Screen>("display_modes")
      .then((v) => {
        set(v);
        fail("");
      })
      .catch((e) => fail(String(e)));
  useEffect(() => {
    void load();
  }, []);
  const pending = info?.remaining != null;
  useEffect(() => {
    if (pending) {
      const t = setInterval(load, 1000);
      return () => clearInterval(t);
    }
  }, [pending]);
  async function change(command: string) {
    wait(true);
    try {
      await invoke(command, { target: info?.modes[choice] });
      await load();
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {!info ? (
        error ? (
          <Button onClick={load}>Повторить</Button>
        ) : (
          <p role="status">Читаем режимы…</p>
        )
      ) : (
        <>
          <p>
            Основной монитор · {mode(info.current)}. Масштабирование на весь
            экран зависит от видеодрайвера. Настройки драйвера и частота не
            меняются.
          </p>
          {info.original ? (
            <>
              <strong role="status">
                {pending
                  ? "Возврат через " + info.remaining + " с"
                  : "До закрытия приложения"}
              </strong>
              {pending && (
                <Button
                  disabled={busy}
                  onClick={() => change("confirm_display")}
                >
                  Оставить до выхода
                </Button>
              )}
              <Button disabled={busy} onClick={() => change("restore_display")}>
                Вернуть {mode(info.original)}
              </Button>
            </>
          ) : info.modes.length ? (
            <>
              <label>
                Пробный режим на 15 секунд
                <select
                  value={choice}
                  onChange={(e) => choose(+e.target.value)}
                >
                  {info.modes.map((m, i) => (
                    <option value={i} key={i}>
                      {mode(m)}
                    </option>
                  ))}
                </select>
              </label>
              <div
                className="screenFrame"
                style={{ aspectRatio: info.current[0] / info.current[1] }}
              >
                <div
                  style={{
                    aspectRatio: info.modes[choice][0] / info.modes[choice][1],
                  }}
                >
                  Пропорции кадра
                </div>
              </div>
              <Button
                className="primary"
                disabled={busy}
                onClick={() => change("try_display")}
              >
                Проверить на мониторе
              </Button>
            </>
          ) : (
            <p>Других режимов с текущей частотой нет.</p>
          )}
        </>
      )}
    </>
  );
}
function Discord() {
  const [text, set] = useState(""),
    [busy, wait] = useState(false);
  return (
    <>
      <p>
        Проверьте Discord до запуска Rust и повторите проверку во время игры.
        Если голосовая связь пропала, сравните состояние процессов и проверьте
        голосовое соединение в настройках Discord. Запущенный процесс сам по
        себе не подтверждает связь.
      </p>
      <Button
        disabled={busy}
        onClick={() => {
          wait(true);
          invoke<boolean[]>("connections")
            .then((flags) =>
              set(
                flags
                  .map(
                    (on, j) =>
                      ["Discord", "winws", "winws2"][j] +
                      (on ? " работает" : " не найден"),
                  )
                  .join(" · "),
              ),
            )
            .catch((e) => set(String(e)))
            .finally(() => wait(false));
        }}
      >
        Проверить процессы
      </Button>
      <div role="status">{busy ? "Проверяем…" : text}</div>
      <Button variant="outline" onClick={() => open("zapret")}>
        Инструкции проекта Zapret <ArrowUpRight />
      </Button>
      <small>Без изменения служб, DNS и VPN.</small>
    </>
  );
}
export function HomeTools() {
  const [id, pick] = useState("");
  function select(next: string) {
    if (next === "art") {
      document.querySelector<HTMLButtonElement>('[data-act="go:11"]')?.click();
      return;
    }
    pick(next);
    document.querySelectorAll<HTMLDetailsElement>(".calc").forEach((el, i) => {
      el.hidden = next !== "calc" + i;
      el.open = !el.hidden;
    });
    document.getElementById("dimensions")!.hidden = next !== "dpi";
    document.querySelector("article")!.scrollTop = 0;
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLButtonElement>(
          next ? "#toolback" : '[data-tool-id="' + id + '"]',
        )
        ?.focus(),
    );
  }
  if (!id)
    return (
      <>
        <Tiles list={tools.slice(0, 8)} onPick={select} />
        <h3>
          В браузере <ArrowUpRight />
        </h3>
        <Tiles list={tools.slice(8)} onPick={select} />
      </>
    );
  const content: Record<string, ReactNode> = {
    cost: <Inventory />,
    screen: <Display />,
    discord: <Discord />,
  };
  return (
    <>
      <Button
        id="toolback"
        variant="ghost"
        className="plain"
        onClick={() => select("")}
      >
        <ArrowLeft />
        Все инструменты
      </Button>
      {content[id] && (
        <Card className="sheet">
          <h2>{tools.find((t) => t[0] === id)?.[1]}</h2>
          {content[id]}
        </Card>
      )}
    </>
  );
}
type Plan = { name: string; id: string; active: boolean };
function Power() {
  const [plans, set] = useState<Plan[]>([]),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [choice, choose] = useState("");
  const active = plans.find((p) => p.active);
  const key = "optimirusterPower";
  const original = localStorage.getItem(key);
  async function run(id?: string) {
    wait(true);
    fail("");
    try {
      if (id && active && !original) localStorage.setItem(key, active.id);
      const results = await invoke<Plan[]>(id ? "change_plan" : "plans", {
        id,
        expected: active?.id,
      });
      set(results);
      const current = results.find((p) => p.active)!;
      choose(current.id);
      if (current.id === localStorage.getItem(key))
        localStorage.removeItem(key);
      if (id) toast("Активная схема · " + current.name);
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void run();
  }, []);
  return (
    <Card className="sheet">
      <h2>Питание</h2>
      <p>
        Выбор действует для всей системы и сохранится после закрытия.
        Производительные схемы могут увеличить нагрев и расход батареи.
      </p>
      {busy && <div role="status">Проверяем схему…</div>}
      {error && (
        <div role="alert">
          {error}
          <Button onClick={() => run()}>Обновить</Button>
        </div>
      )}
      {active && (
        <>
          <label>
            Сейчас · {active.name}
            <select
              disabled={busy}
              value={choice}
              onChange={(e) => choose(e.target.value)}
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div className="wrap">
            <Button
              disabled={busy || choice === active.id}
              onClick={() => run(choice)}
            >
              Переключить схему
            </Button>
            {original && original !== active.id && (
              <Button disabled={busy} onClick={() => run(original)}>
                Вернуть исходную
              </Button>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
export function SystemTools({ data }: { data: Data }) {
  const [target, set] = useState(localStorage.getItem("optimi.target") || "90");
  const runs: {
    fps: number;
    one: number;
    at: number;
    build?: string;
    revision?: string;
  }[] = JSON.parse(localStorage.optimirusterRuns || "[]");
  const last = runs.find(
    (r) => r.build === data.build && r.revision === data.view.revision,
  );
  const valid = Number.isInteger(+target) && +target >= 30 && +target <= 360;
  const ratio = last ? Math.min(last.fps, last.one * 1.6) / Number(target) : 0;
  const tier = ratio < 0.75 ? 0 : ratio < 1 ? 1 : 2;
  return (
    <>
      <Card className="sheet">
        <h2>
          <Cpu />
          Подбор графики
        </h2>
        <p>
          Последний замер для этой сборки и сохранённых настроек. Для достижения
          цели средний FPS должен быть не ниже заданного, а 1% Low — не ниже
          62,5% цели. Это ориентир для выбора пресета. Правки сначала попадут в
          очередь.
        </p>
        <label>
          Цель в FPS
          <input
            id="fpsTarget"
            type="number"
            value={target}
            min="30"
            max="360"
            onChange={(e) => {
              set(e.target.value);
              if (e.target.validity.valid)
                localStorage.setItem("optimi.target", e.target.value);
            }}
          />
        </label>
        {!valid ? (
          <p role="alert">Введите целое число от 30 до 360.</p>
        ) : last ? (
          <>
            <strong>
              {last.fps} FPS · 1% Low {last.one}
            </strong>
            {ratio >= 1 ? (
              <p>
                Цель достигнута по выбранному критерию. Сохраните текущий
                профиль.
              </p>
            ) : (
              <Button className="primary" data-act={"preset:" + tier}>
                В очередь · {tier ? "Баланс" : "Больше FPS"}
              </Button>
            )}
          </>
        ) : (
          <p>
            Пока нет подходящего замера. Сохраните настройки и измерьте FPS в
            Rust.
          </p>
        )}
        <div className="wrap">
          <Button data-act="go:6">Открыть бенчмарк</Button>
          <Button data-act="comfort">Снизить тряску камеры</Button>
          <Button data-act="vegetation">Минимум травы в CFG</Button>
        </div>
      </Card>
      <Power />
      <h3>
        Настройки Windows <ArrowUpRight />
      </h3>
      <Tiles list={windows} onPick={() => {}} />
    </>
  );
}
