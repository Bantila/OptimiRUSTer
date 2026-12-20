import { useEffect, useState, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Activity, Play, Gauge, RotateCcw } from "lucide-react";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Dialog, useTask } from "./common";
import {
  type Values,
  type Data,
  type Profile,
  fields,
  toast,
  preset,
  date,
} from "./ui";
import {
  type Report,
  history,
  summarize,
  graphicKeys,
  reportGraphics,
} from "./tools";
import { collect, SensorStats } from "./telemetry";
import { Power } from "./workshop";
export type EditorProps = {
  d: Data;
  update: (d: Data) => void;
  queue: (values: Values) => void;
  dirty: boolean;
};
const scenes = [
  "Свободный маршрут",
  "Строительство",
  "Рейд",
  "Полёт",
  "Природа",
];
const score = (r: Report) => Math.min(r.fps, r.one * 1.6);
let until = 0;
async function measure(d: Data, scene: string, seconds: number, title: string) {
  if (until) throw Error("Другой замер уже запущен");
  until = Date.now() + seconds * 1000;
  try {
    const latest = await invoke<Data>("load");
    if (latest.view.revision !== d.view.revision)
      throw Error("Настройки изменились. Обновите данные.");
    const { frames, summary } = await collect(() =>
      invoke<number[]>("capture", { seconds }),
    );
    const end = await invoke<Data>("load");
    if (end.view.revision !== d.view.revision)
      throw Error("Во время теста изменились CFG. Повторите замер.");
    const graphics = Object.fromEntries(
      graphicKeys.filter((k) => k in d.view.cfg).map((k) => [k, d.view.cfg[k]]),
    );
    const report = {
      ...summarize(frames, title),
      sensors: summary,
      graphics,
      revision: d.view.revision,
      build: d.build,
      scene,
      seconds,
    };
    localStorage.optimirusterRuns = JSON.stringify(
      [report, ...history()].slice(0, 30),
    );
    return report;
  } finally {
    until = 0;
  }
}
function Timer() {
  const [now, set] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  return (
    <span role="status">
      {until
        ? "Идёт запись · " + Math.max(0, Math.ceil((until - now) / 1000)) + " с"
        : ""}
    </span>
  );
}
export function Bench({ d, dirty, queue }: EditorProps) {
  const [scene, select] = useState(scenes[0]),
    [seconds, duration] = useState(30),
    [title, name] = useState(""),
    { busy, run } = useTask();
  const list = history(),
    completed = new Set(
      list
        .filter((r) => r.revision === d.view.revision && r.build === d.build)
        .map((r) => r.scene),
    );
  return (
    <>
      <Card className="sheet">
        <h2>
          <Activity />
          Замер кадров RustClient.exe
        </h2>
        <p>
          Зайдите на сервер и повторяйте одинаковый маршрут. В отчёт также
          попадают меню и фоновые кадры.
        </p>
        <div className="wrap">
          <select
            id="scene"
            aria-label="Сценарий"
            value={scene}
            onChange={(e) => select(e.target.value)}
          >
            {scenes.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <input
            id="runName"
            aria-label="Название"
            maxLength={60}
            value={title}
            onChange={(e) => name(e.target.value)}
            placeholder="Название теста"
          />
          <select
            aria-label="Длительность"
            id="duration"
            value={seconds}
            onChange={(e) => duration(+e.target.value)}
          >
            {[30, 60, 180, 900].map((n) => (
              <option key={n} value={n}>
                {n} с
              </option>
            ))}
          </select>
          <Button
            data-act="run"
            disabled={busy || dirty}
            className="primary"
            onClick={() =>
              run(async () => {
                await measure(d, scene, seconds, title || "Rust");
                toast("Отчёт сохранён");
              })
            }
          >
            <Play />
            Начать замер
          </Button>
        </div>
        <Timer />
        {dirty && <p>Примените или сбросьте изменения перед тестом.</p>}
        <h3>Серия для текущего профиля</h3>
        <div className="wrap">
          {scenes.slice(1).map((s) => (
            <span className="step" key={s}>
              {completed.has(s) ? "✓" : "○"} {s}
            </span>
          ))}
        </div>
        <Button data-act="go:12">
          <Gauge />
          Автооптимизация
        </Button>
      </Card>
      {!!list.length && (
        <>
          <h3>Локальный рейтинг по среднему FPS</h3>
          <div className="panel">
            {[...list]
              .sort((a, b) => b.fps - a.fps)
              .slice(0, 5)
              .map((r, i) => (
                <div className="row" key={r.at}>
                  <div>
                    {i + 1}. {r.title}
                    <small>{date(r.at)}</small>
                  </div>
                  <strong>{r.fps} FPS</strong>
                </div>
              ))}
          </div>
        </>
      )}
      <h3>История замеров</h3>
      {!list.length && <p>Здесь появятся последние 30 отчётов.</p>}
      {list.map((r, j) => {
        const prior = list
          .slice(j + 1)
          .find(
            (p) =>
              p.scene === r.scene &&
              p.build === r.build &&
              p.seconds === r.seconds,
          );
        const peak = Math.max(...r.series),
          changed = graphicKeys.filter(
            (k) => r.graphics?.[k] !== prior?.graphics?.[k],
          );
        return (
          <div key={r.at} className="block report">
            <div className="line">
              <strong>{r.title}</strong>
              <small>
                {r.scene} · {r.seconds} с · {date(r.at)} · {r.n} кадров
              </small>
            </div>
            <div className="metrics">
              {[
                ["Средний FPS", r.fps],
                ["5% Low", r.low],
                ["1% Low", r.one],
                ["Кадры > 50 мс", r.stalls],
              ].map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  {v}
                </div>
              ))}
            </div>
            <SensorStats rows={r.sensors} />
            <svg
              className="chart"
              viewBox="0 0 400 50"
              preserveAspectRatio="none"
            >
              <polyline
                points={r.series
                  .map((t, x) =>
                    [
                      (x * 400) / Math.max(1, r.series.length - 1),
                      48 - (44 * t) / peak,
                    ].join(","),
                  )
                  .join(" ")}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              />
            </svg>
            <small>
              Пик среднего времени кадра {peak.toFixed(1)} мс{" "}
              {prior &&
                " · Δ " +
                  (r.fps - prior.fps).toFixed(1) +
                  " FPS к прошлому замеру этой сцены"}
            </small>
            {r.graphics && prior?.graphics && (
              <details>
                <summary>Отличия графики · {changed.length}</summary>
                {changed.map((k) => (
                  <div className="row" key={k}>
                    {fields[k][0]}
                    <code>
                      {prior.graphics?.[k]} → {r.graphics?.[k]}
                    </code>
                  </div>
                ))}
              </details>
            )}
            {r.graphics && r.build === d.build && (
              <Button
                data-act={"report:" + j}
                onClick={() => queue(reportGraphics(j, d.build))}
              >
                Графика этого замера в очередь
              </Button>
            )}
          </div>
        );
      })}
    </>
  );
}
type Series = {
  backup: string;
  revision: string;
  build: string;
  target: number;
  seconds: number;
  scene: string;
  results: Report[];
  phase?: "exit" | "run";
  done?: number;
};
const key = "optimiruster.series.v1";
const names = ["Исходный профиль", "Детализация", "Баланс", "Больше FPS"];
function readSeries(): Series | undefined {
  try {
    const x = JSON.parse(localStorage.getItem(key) || "null");
    if (
      x &&
      Array.isArray(x.results) &&
      x.results.length <= 4 &&
      typeof x.revision === "string"
    )
      return x;
  } catch {}
}
function winner(s: Series) {
  const matched = s.results.findIndex((r) => score(r) >= s.target);
  if (matched !== -1) return matched;
  return s.results.reduce(
    (best, r, j) => (score(r) > score(s.results[best]) ? j : best),
    0,
  );
}
export function Optimize({ d, dirty, queue, update }: EditorProps) {
  const [autoLaunch, toggleLaunch] = useState(false);
  const [session, set] = useState(readSeries),
    [target, setTarget] = useState(
      localStorage.getItem("optimi.target") || "90",
    ),
    [seconds, duration] = useState(30),
    [scene, select] = useState(scenes[0]),
    [prompt, ask] = useState(""),
    [armed, arm] = useState(false),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const lock = useRef(false),
    mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  const valid = Number.isInteger(+target) && +target >= 30 && +target <= 360;
  const last = history().find(
    (r) => r.build === d.build && r.revision === d.view.revision,
  );
  const index = session?.results.length ?? 0,
    done = session?.done !== undefined,
    conflict =
      session &&
      (session.revision !== d.view.revision || session.build !== d.build);
  function remember(s?: Series) {
    if (s) localStorage.setItem(key, JSON.stringify(s));
    else localStorage.removeItem(key);
    set(s);
  }
  async function execute(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      if (dirty) throw Error("Сначала примените или сбросьте очередь");
      await fn();
    } catch (e) {
      fail(String(e));
      arm(false);
      toast(e);
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  async function start() {
    if (!valid || d.stats.blocked)
      throw Error("Закройте игру и проверьте цель");
    const profiles = await invoke<Profile[]>("save", {
      revision: d.view.revision,
      name: "До автооптимизации · " + date(Date.now()),
      cfg: {},
      binds: {},
    });
    const backup = profiles.find((p) => p.revision === d.view.revision);
    if (!backup) throw Error("Нет контрольной копии");
    localStorage.setItem("optimi.target", target);
    remember({
      backup: backup.id,
      revision: d.view.revision,
      build: d.build,
      target: +target,
      scene,
      seconds,
      results: [],
    });
    update({ ...d, profiles });
    arm(true);
    if (autoLaunch && mounted.current) await invoke("launch");
  }
  async function next(s: Series, rollback = false) {
    if (s.revision !== d.view.revision || s.build !== d.build)
      throw Error(
        "Версия или CFG изменились. Вернитесь к копии через «Профили».",
      );
    if (d.stats.blocked) throw Error("Дождитесь выхода из игры");
    const best = winner(s),
      final =
        rollback ||
        s.results.length === 4 ||
        score(s.results[best]) >= s.target;
    const choice = rollback ? 0 : final ? best : s.results.length;
    const cfg = choice
      ? Object.fromEntries(
          Object.entries(preset(3 - choice)).filter(([k]) => k in d.view.cfg),
        )
      : {};
    const base = await invoke<Data["view"]>("preview", { id: s.backup });
    if (!mounted.current) return;
    const same = choice
      ? Object.entries(cfg).every(([k, v]) => d.view.cfg[k] === v)
      : d.view.revision === base.revision;
    const after = same
      ? await invoke<Data>("load")
      : await invoke<Data>("apply", {
          revision: s.revision,
          cfg,
          binds: {},
          scope: "cfgonly",
          restore: choice ? null : s.backup,
        });
    if (same && after.view.revision !== s.revision)
      throw Error("Файлы изменились. Обновите данные.");
    update(after);
    remember(
      rollback
        ? undefined
        : {
            ...s,
            phase: "run",
            revision: after.view.revision,
            done: final ? choice : undefined,
          },
    );
    if (final) arm(false);
    else if (autoLaunch && mounted.current) await invoke("launch");
  }
  const awaiting = !!session && !done && index > 0 && session.phase === "exit";
  useEffect(() => {
    if (
      armed &&
      !prompt &&
      session &&
      awaiting &&
      !d.stats.blocked &&
      !dirty &&
      !busy &&
      !conflict
    ) {
      const id = setTimeout(() => void execute(() => next(session)), 300);
      return () => clearTimeout(id);
    }
  }, [
    session,
    armed,
    d.stats.blocked,
    dirty,
    busy,
    conflict,
    awaiting,
    prompt,
  ]);
  function record() {
    if (!session) return;
    void execute(async () => {
      const r = await measure(d, session.scene, session.seconds, names[index]);
      if (!mounted.current) {
        toast("Замер есть в истории. Повторите шаг на странице оптимизации.");
        return;
      }
      const s: Series = {
        ...session,
        results: [...session.results, r],
        phase: "exit",
      };
      localStorage.setItem(key, JSON.stringify(s));
      if (mounted.current) set(s);
      if (d.stats.blocked)
        toast("Замер сохранён. Закройте Rust штатно для смены настроек.");
    });
  }
  return (
    <>
      <Card className="sheet">
        <h2>
          <Gauge />
          Автооптимизация Rust
        </h2>
        {!session ? (
          <>
            <p>
              Сравним исходную графику с пресетами по очереди. Как только
              средний FPS достигнет цели, а 1% Low достигнет 62,5% цели, перебор
              остановится. Иначе останется лучший результат по меньшему из FPS и
              1% Low × 1,6.
            </p>
            <div className="wrap">
              <label>
                Цель в FPS
                <input
                  id="fpsTarget"
                  type="number"
                  value={target}
                  min={30}
                  max={360}
                  onChange={(e) => setTarget(e.target.value)}
                />
              </label>
              <label>
                Маршрут
                <select value={scene} onChange={(e) => select(e.target.value)}>
                  {scenes.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label>
                Замер
                <select
                  id="autoDuration"
                  value={seconds}
                  onChange={(e) => duration(+e.target.value)}
                >
                  {[30, 60, 180].map((s) => (
                    <option key={s} value={s}>
                      {s} с
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="autolaunch">
              <input
                id="autoLaunch"
                type="checkbox"
                checked={autoLaunch}
                onChange={(e) => toggleLaunch(e.target.checked)}
              />{" "}
              Запускать Rust через Steam в начале каждого прохода
            </label>
            {!valid && <p role="alert">Введите целое число от 30 до 360.</p>}
            <Button
              id="autoStart"
              disabled={!valid || dirty || busy || !!d.stats.blocked}
              className="primary"
              onClick={() => ask("start")}
            >
              Начать серию
            </Button>
            {last && valid && (
              <p>
                Последний замер · {last.fps} FPS, 1% Low {last.one}.{" "}
                {score(last) >= +target ? (
                  "Цель достигнута."
                ) : (
                  <Button
                    onClick={() =>
                      queue(preset(score(last) < +target * 0.75 ? 0 : 1))
                    }
                  >
                    Быстрый подбор в очередь
                  </Button>
                )}
              </p>
            )}
          </>
        ) : (
          <>
            <p>
              {session.scene} · {session.seconds} с · цель {session.target} FPS
              · копия {session.backup}
            </p>
            <div className="series">
              {names.map((n, j) => (
                <div
                  key={n}
                  className={j === (session.done ?? index) ? "chosen" : ""}
                >
                  <small>{n}</small>
                  <strong>{session.results[j]?.fps ?? "—"} FPS</strong>
                  <small>1% Low · {session.results[j]?.one ?? "—"}</small>
                </div>
              ))}
            </div>
            <SensorStats
              rows={session.results[session.done ?? index - 1]?.sensors}
            />
            <strong role="status">
              {conflict
                ? "Изменены CFG или сборка. Смена остановлена."
                : done
                  ? "Выбран профиль · " + names[session.done!]
                  : awaiting
                    ? "Закройте Rust штатно для перехода к следующему шагу."
                    : "Зайдите на тот же сервер и запустите замер в начале маршрута."}
            </strong>
            <Timer />
            <div className="wrap">
              {!conflict && !done && !awaiting && (
                <>
                  <Button
                    data-act="launch"
                    disabled={busy || !!d.stats.blocked}
                  >
                    Запустить Rust
                  </Button>
                  <Button
                    disabled={busy || dirty}
                    id="autoMeasure"
                    className="primary"
                    onClick={record}
                  >
                    Измерить
                  </Button>
                </>
              )}
              {!conflict && !done && (
                <Button
                  id="autoPause"
                  disabled={busy}
                  onClick={() => (armed ? arm(false) : ask("resume"))}
                >
                  {armed ? "Приостановить смену" : "Продолжить серию"}
                </Button>
              )}
              {!conflict && (
                <Button
                  id="autoUndo"
                  disabled={busy || dirty || !!d.stats.blocked}
                  onClick={() => ask("undo")}
                >
                  <RotateCcw />К исходному
                </Button>
              )}
              <Button
                disabled={busy}
                id="autoFinish"
                onClick={() => ask("finish")}
              >
                Завершить без изменений
              </Button>
            </div>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        {dirty && <p>Сначала примените или сбросьте изменения в очереди.</p>}
      </Card>
      <Card className="sheet">
        <h2>Быстрые настройки</h2>
        <div className="wrap">
          <Button data-act="go:6">Бенчмарк</Button>
          <Button data-act="go:14">Твики Windows</Button>
          <Button
            onClick={() =>
              queue({
                "client.headbob": "False",
                "client.clampscreenshake": "True",
              })
            }
          >
            Снизить тряску камеры
          </Button>
          <Button
            onClick={() =>
              queue({
                "grass.quality": "0",
                "grass.distance": "0",
                "grass.displacement": "False",
              })
            }
          >
            Минимум травы в CFG
          </Button>
        </div>
      </Card>
      <Power />
      {prompt && (
        <Dialog
          title={
            prompt === "finish"
              ? "Завершить серию?"
              : prompt === "undo"
                ? "Вернуться к исходному профилю?"
                : "Разрешить подбор графики?"
          }
          close={() => ask("")}
          label="Подтвердить"
          action="autoConfirm"
          submit={async () => {
            const p = prompt;
            ask("");
            if (p === "finish") {
              toggleLaunch(false);
              arm(false);
              remember();
              return;
            }
            if (p === "resume") {
              arm(true);
              return;
            }
            await execute(() =>
              p === "undo" ? next(session!, true) : start(),
            );
          }}
        >
          {prompt === "finish"
            ? "Оставим текущие CFG. Копии останутся в профилях."
            : prompt === "undo"
              ? "Восстановим client.cfg из исходной копии. Бинды сохранятся."
              : "Программа сохранит исходный профиль и сможет автоматически менять client.cfg после каждого замера и выхода из игры. До четырёх проходов. В каждом проходе зайдите на сервер и нажмите «Измерить». При уходе со страницы автоматическая смена приостановится. Windows не меняется."}
          {(prompt === "resume" || prompt === "start") && (
            <p>
              {autoLaunch
                ? "Разрешён запуск Rust через Steam для каждого нового прохода."
                : "Запускайте Rust вручную для каждого прохода."}
            </p>
          )}
        </Dialog>
      )}
    </>
  );
}
