import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Dialog, useTask } from "./common";
import { type Data, copy, date, toast } from "./ui";
import { cameras, gib } from "./tools";
import { read, ingest } from "./players";
import { Gpus } from "./telemetry";
import { WindowsLinks } from "./workshop";

export function Machine({ d }: { d: Data }) {
  const s = d.stats;
  return (
    <>
      <div id="stats" className="grid">
        <Card className="sheet">
          <h2>Процессор</h2>
          {s.cpu}
          <p>
            Потоки · {s.threads} · Загрузка {s.usage ?? "—"}%
          </p>
          {s.usage != null && <progress value={s.usage} max={100} />}
        </Card>
        <Card className="sheet">
          <h2>Видеоадаптеры</h2>
          {s.gpu.join(" · ") || "Не определены"}
        </Card>
        {(
          [
            ["Оперативная память", s.ram, s.available],
            ["Диск с игрой", s.total, s.free],
          ] as const
        ).map(([label, total, free]) => (
          <Card key={label} className="sheet">
            <h2>{label}</h2>
            <strong>
              {gib(total - free)} из {gib(total)}
            </strong>
            <progress value={total - free} max={total || 1} />
            <p>Доступно {gib(free)}</p>
          </Card>
        ))}
      </div>
      <Gpus />
      <p className="path">{d.dir}</p>
      <WindowsLinks />
    </>
  );
}
export function Cameras({ q }: { q: string }) {
  const rows = Object.entries(cameras).flatMap(([name, s]) => {
    const codes = s
      .split(" ")
      .filter((k) => (name + " " + k).toLowerCase().includes(q));
    return codes.length
      ? [
          <Card key={name} className="sheet cameras">
            <h2>{name}</h2>
            <div className="wrap">
              {codes.map((k) => (
                <Button key={k} onClick={() => copy(k)}>
                  {k}
                </Button>
              ))}
            </div>
          </Card>,
        ]
      : [];
  });
  return (
    <>
      <p>
        Нажмите код, чтобы скопировать. Вместо звёздочек подставьте цифры со
        станции.
      </p>
      {rows.length ? rows : <p>Коды не найдены</p>}
    </>
  );
}
export function Players() {
  const [all, set] = useState(read),
    [who, choose] = useState(""),
    [stat, select] = useState(""),
    input = useRef<HTMLInputElement>(null),
    { busy, run } = useTask();
  const ids = [...new Set(all.map((r) => r.id))],
    metrics = [...new Set(all.flatMap((s) => Object.keys(s.stats)))].sort();
  const metric = metrics.includes(stat) ? stat : metrics[0],
    player = ids.includes(who) ? who : ids[0];
  const latest = ids
    .map((id) => all.find((r) => r.id === id)!)
    .filter((r) => metric in r.stats)
    .sort((a, b) => b.stats[metric] - a.stats[metric]);
  const entries = all.filter((r) => r.id === player && metric in r.stats),
    peak = Math.max(1, ...entries.map((r) => Math.abs(r.stats[metric])));
  return (
    <>
      <Card className="sheet">
        <h2>Локальная статистика</h2>
        <p>
          Добавьте JSON Rust в формате Steam GetUserStatsForGame. На этом ПК
          сохраняются SteamID, время импорта и показатели последних 100 снимков.
        </p>
        <input
          ref={input}
          hidden
          multiple
          id="import"
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const el = e.currentTarget;
            if (el.files?.length)
              void run(async () => {
                try {
                  await ingest(el.files!);
                  set(read());
                } finally {
                  el.value = "";
                }
              });
          }}
        />
        <Button
          disabled={busy}
          className="primary"
          onClick={() => input.current?.click()}
        >
          Добавить снимки
        </Button>
      </Card>
      {!!all.length && (
        <div className="grid">
          <div>
            <label>
              Показатель
              <select value={metric} onChange={(e) => select(e.target.value)}>
                {metrics.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <h3>Рейтинг по последнему снимку</h3>
            <div className="panel">
              {latest.map((r, j) => (
                <div className="row" key={r.id}>
                  <code>
                    {j + 1}. {r.id}
                  </code>
                  <strong>{r.stats[metric]}</strong>
                </div>
              ))}
              {!latest.length && <p>Нет данных</p>}
            </div>
          </div>
          <div>
            <label>
              SteamID
              <select value={player} onChange={(e) => choose(e.target.value)}>
                {ids.map((id) => (
                  <option key={id}>{id}</option>
                ))}
              </select>
            </label>
            <h3>История игрока</h3>
            <div className="panel">
              {entries.map((r, i) => (
                <div key={i} className="row">
                  <div className="bar">
                    {date(r.at)}
                    <progress value={Math.abs(r.stats[metric])} max={peak} />
                  </div>
                  <strong>{r.stats[metric]}</strong>
                </div>
              ))}
              {!entries.length && <p>Нет значений для этого игрока</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
type Status = {
  path: string | null;
  pid: number | null;
  plugins: string[];
  exit: string | null;
};
const params = [
  ["seed", "Сид", 0, 2147483647],
  ["world", "Размер карты", 1000, 6000],
  ["port", "Порт", 1024, 65532],
  ["players", "Игроки", 1, 500],
] as const;
export function Server() {
  const [status, set] = useState<Status>(),
    [path, show] = useState(""),
    [v, edit] = useState({ seed: 1234, world: 3500, port: 28015, players: 4 }),
    { busy, run } = useTask();
  const valid = params.every(
    ([key, , min, max]) =>
      Number.isInteger(v[key]) && v[key] >= min && v[key] <= max,
  );
  async function check() {
    set(await invoke<Status>("server_status"));
  }
  useEffect(() => {
    void run(check);
  }, []);
  const cmd =
    "RustDedicated.exe -batchmode +server.ip 127.0.0.1 +server.port " +
    v.port +
    ' +server.level "Procedural Map" +server.seed ' +
    v.seed +
    " +server.worldsize " +
    v.world +
    " +server.maxplayers " +
    v.players +
    ' +server.hostname "OptimiRUSTer" +server.identity "optimiruster_' +
    v.seed +
    "_" +
    v.world +
    '"';
  return (
    <>
      <Card className="sheet">
        <h2>Локальный сервер</h2>
        {status?.path ? (
          <>
            <strong>
              {status.pid
                ? "Процесс · " + status.pid
                : status.exit
                  ? "Завершён · " + status.exit
                  : "Сервер установлен"}
            </strong>
            <p className="path">{status.path}</p>
            <details>
              <summary>
                Плагины Oxide и Carbon · {status.plugins.length}
              </summary>
              {status.plugins.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </details>
          </>
        ) : (
          <p>
            {status
              ? "Установите Rust Dedicated Server в библиотеку игры или в папку server рядом с приложением."
              : "Проверяем установку…"}
          </p>
        )}
        <div className="wrap">
          <Button disabled={busy} onClick={() => run(check)}>
            Проверить
          </Button>
          <Button
            disabled={busy}
            onClick={() => run(() => invoke("open_tool", { id: "install" }))}
          >
            Установить через Steam
          </Button>
        </div>
      </Card>
      <Card className="sheet">
        <h2>Параметры запуска</h2>
        <div className="wrap">
          {params.map(([key, label, min, max]) => (
            <label key={key}>
              {label}
              <input
                type="number"
                id={key}
                min={min}
                max={max}
                value={Number.isNaN(v[key]) ? "" : v[key]}
                onChange={(e) => edit({ ...v, [key]: e.target.valueAsNumber })}
              />
            </label>
          ))}
        </div>
        {valid ? (
          <code>{cmd}</code>
        ) : (
          <p role="alert">Проверьте диапазоны параметров.</p>
        )}
        <div className="wrap">
          <Button
            className="primary"
            disabled={!valid || busy || !!status?.pid}
            onClick={() =>
              run(async () => show(await invoke<string>("server_path")))
            }
          >
            Запустить сервер
          </Button>
          <Button disabled={!valid} onClick={() => copy(cmd)}>
            Копировать команду
          </Button>
          <Button
            disabled={!valid}
            onClick={() => copy("client.connect 127.0.0.1:" + v.port)}
          >
            Команда для F1
          </Button>
        </div>
      </Card>
      {path && (
        <Dialog
          title="Запустить отдельный процесс?"
          close={() => show("")}
          action="confirmserver"
          label="Запустить"
          submit={async () => {
            const pid = await invoke("start_server", { path, ...v });
            show("");
            toast("Запущен процесс " + pid);
            await check();
          }}
        >
          <p className="path">{path}</p>Адрес 127.0.0.1 · порт {v.port}. Для
          остановки введите quit в консоль сервера.
        </Dialog>
      )}
    </>
  );
}
