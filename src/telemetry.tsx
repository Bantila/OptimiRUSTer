import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Card } from "./components/ui/card";
type Reading = {
  index: number;
  name: string;
  usage: number | null;
  temperature: number | null;
  used: number | null;
  total: number | null;
};
export type Summary = {
  name: string;
  n: number;
  average: number | null;
  peakTemp: number | null;
  peakUsed: number | null;
};
async function sensors() {
  return invoke<Reading[]>("sensors");
}
function watch(receive: (rows: Reading[]) => void) {
  let active = true,
    pending: Promise<void> | undefined;
  function tick() {
    if (pending) return;
    pending = sensors()
      .then(receive, () => receive([]))
      .finally(() => {
        pending = undefined;
      });
  }
  const timer = setInterval(() => {
    if (active) tick();
  }, 4000);
  tick();
  return async () => {
    active = false;
    clearInterval(timer);
    await pending;
  };
}
export function Gpus() {
  const [rows, show] = useState<Reading[]>();
  useEffect(() => {
    const stop = watch(show);
    return () => {
      void stop();
    };
  }, []);
  if (!rows) return <p>Проверяем датчики NVIDIA…</p>;
  if (!rows.length) return <p>Нет доступных показаний NVIDIA.</p>;
  return (
    <>
      {rows.map((r) => (
        <Card className="sheet" key={r.index} data-sensor={r.index}>
          <h2>{r.name}</h2>
          <div className="series">
            <div>
              <small>Загрузка</small>
              <strong>{r.usage ?? "—"} %</strong>
            </div>
            <div>
              <small>Температура</small>
              <strong>{r.temperature ?? "—"} °C</strong>
            </div>
            <div>
              <small>Видеопамять · МиБ</small>
              <strong>
                {r.used ?? "—"} / {r.total ?? "—"}
              </strong>
            </div>
          </div>
          <p>Весь адаптер · опрос NVIDIA каждые 4 секунды</p>
        </Card>
      ))}
    </>
  );
}
export async function collect(capture: () => Promise<number[]>) {
  const samples = new Map<number, Reading[]>();
  const stop = watch((rows) => {
    for (const r of rows) {
      if (!samples.has(r.index)) samples.set(r.index, []);
      samples.get(r.index)!.push(r);
    }
  });
  let frames: number[];
  try {
    frames = await capture();
  } finally {
    await stop();
  }
  const summary: Summary[] = [];
  for (const rows of samples.values()) {
    const values = (key: "usage" | "temperature" | "used") =>
      rows.map((r) => r[key]).filter((n) => n !== null);
    const load = values("usage"),
      temps = values("temperature"),
      used = values("used");
    summary.push({
      name: rows[0].name,
      n: rows.length,
      average: load.length
        ? Math.round(load.reduce((a, b) => a + b) / load.length)
        : null,
      peakTemp: temps.length ? Math.max(...temps) : null,
      peakUsed: used.length ? Math.max(...used) : null,
    });
  }
  return { frames, summary };
}
export function SensorStats({ rows }: { rows?: Summary[] }) {
  return (
    <>
      {rows?.map((row, i) => (
        <p key={i} className="adapter">
          {row.name} · весь адаптер · опросов {row.n} · средняя загрузка{" "}
          {row.average ?? "—"} % · максимум {row.peakTemp ?? "—"} °C и{" "}
          {row.peakUsed ?? "—"} МиБ
        </p>
      ))}
    </>
  );
}
