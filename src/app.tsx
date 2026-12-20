import "./style.css";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import { Shell, Preferences } from "./shell";
import { Settings } from "./settings";
import { Keys } from "./keys";
import { Diff, Profiles, type Restore, type Patch } from "./profiles";
import { Machine, Server, Players, Cameras } from "./extras";
import { Sketch } from "./calculators";
import { HomeTools } from "./workshop";
import { Windows } from "./windows";
import { Bench, Optimize } from "./benchmark";
import { Dialog, Notifications, useTask } from "./common";
import { Button } from "./components/ui/button";
import {
  type Data,
  type Profile,
  type Stats,
  type Values,
  toast,
  date,
  fields,
} from "./ui";

const empty = (): Patch => ({ cfg: {}, binds: {} });
function merge(base: Values, draft: Values, values: Values, bind = false) {
  const result = { ...draft };
  for (const [k, v] of Object.entries(values)) {
    if (!bind && (!Object.hasOwn(base, k) || !Object.hasOwn(fields, k)))
      continue;
    if ((base[k] ?? "") === v) delete result[k];
    else result[k] = v;
  }
  return result;
}
function App() {
  const [data, set] = useState<Data>(),
    [error, fail] = useState(""),
    [options, offer] = useState<Profile[]>([]),
    [recovery, recover] = useState("");
  const [page, show] = useState(0),
    [search, setSearch] = useState(""),
    [patch, edit] = useState(empty),
    [dialog, ask] = useState(""),
    [restore, select] = useState<Restore>(),
    [name, title] = useState("");
  const { run, busy } = useTask();
  function reset() {
    edit(empty());
  }
  function close() {
    ask("");
    select(undefined);
  }
  async function refresh() {
    const d = await invoke<Data>("load");
    set(d);
    reset();
    close();
    fail("");
  }
  async function init() {
    try {
      await refresh();
    } catch (e) {
      fail(String(e));
      offer(await invoke<Profile[]>("recovery_options"));
    }
  }
  useEffect(() => {
    void run(init);
  }, []);
  useEffect(() => {
    if (!data) return;
    let valid = true,
      pending = false;
    const timer = setInterval(async () => {
      if (pending) return;
      pending = true;
      try {
        const stats = await invoke<Stats>("monitor");
        if (valid)
          set((d) =>
            d && (page === 5 || d.stats.blocked !== stats.blocked)
              ? { ...d, stats }
              : d,
          );
      } catch (e) {
        if (valid) toast(e);
      } finally {
        pending = false;
      }
    }, 4000);
    return () => {
      valid = false;
      clearInterval(timer);
    };
  }, [!!data, page]);
  if (!data)
    return (
      <div className="startup">
        <h1>OptimiRUSTer</h1>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <Button disabled={busy} onClick={() => run(init)}>
              Повторить
            </Button>
            <details className="standalone">
              <summary>Твики Windows без запуска игры</summary>
              <Windows />
            </details>
            {options.map((p) => (
              <div key={p.id} className="row">
                {p.name} · {date(+p.id)}
                <Button onClick={() => recover(p.id)}>Восстановить</Button>
              </div>
            ))}
            {recovery && (
              <Dialog
                title="Создать недостающие файлы?"
                close={() => recover("")}
                action="recover"
                label="Создать"
                submit={async () => {
                  const files = await invoke<string[]>("recover", {
                    id: recovery,
                  });
                  recover("");
                  toast("Созданы " + files.join(", "));
                  await init();
                }}
              >
                При необходимости создадим папку cfg и восстановим client.cfg и
                keys.cfg. Существующие файлы останутся на месте.
              </Dialog>
            )}
          </>
        ) : (
          <p>Читаем файлы Rust…</p>
        )}
      </div>
    );
  const d = data,
    base = d.view,
    q = search.trim().toLowerCase(),
    n = Object.keys(patch.cfg).length + Object.keys(patch.binds).length;
  const args = { revision: base.revision, ...patch };
  const current = {
    cfg: { ...base.cfg, ...patch.cfg },
    binds: { ...base.binds, ...patch.binds },
  };
  function pick(v: Partial<Patch>) {
    edit((p) => ({
      cfg: merge(base.cfg, p.cfg, v.cfg ?? {}),
      binds: merge(base.binds, p.binds, v.binds ?? {}, true),
    }));
  }
  const queue = (cfg: Values) => pick({ cfg });
  const editor = { d, update: set, dirty: !!n, queue };
  function go(id: number) {
    show(id);
    setSearch("");
  }
  async function launch() {
    await invoke("launch");
    close();
  }
  function act(action: string) {
    if (action.startsWith("go:")) go(+action.slice(3));
    if (action === "reset") reset();
    if (action === "review") ask("review");
    if (action === "save") {
      title("");
      ask("save");
    }
    if (action === "launch") n ? ask("launch") : void run(launch);
    if (action === "refresh") n ? ask("refresh") : void run(refresh);
  }
  return (
    <>
      <Shell
        {...{ page, d, search, setSearch, n, act }}
        block={d.stats.blocked}
      >
        {[0, 1, 3].includes(page) && (
          <Settings
            page={page}
            q={q}
            base={base.cfg}
            draft={patch.cfg}
            queue={queue}
          />
        )}
        {page === 2 && (
          <Keys
            q={q}
            base={base.binds}
            draft={patch.binds}
            queue={(binds) => pick({ binds })}
          />
        )}
        {page === 4 && (
          <Profiles
            d={d}
            update={set}
            current={current}
            pick={pick}
            review={(r) => {
              select(r);
              ask("review");
            }}
          />
        )}
        {page === 5 && <Machine d={d} />}
        {page === 6 && <Bench {...editor} />}
        {page === 7 && <Cameras q={q} />}
        {page === 8 && <Server />}
        {page === 9 && <HomeTools data={d} go={go} />}
        {page === 10 && <Players />}
        {page === 11 && <Sketch />}
        {page === 12 && <Optimize {...editor} />}
        {page === 13 && <Preferences />}
        {page === 14 && <Windows />}
      </Shell>
      {dialog === "save" && (
        <Dialog
          title="Сохранить профиль"
          close={close}
          action="store"
          label="Сохранить"
          disabled={!name.trim()}
          submit={async () => {
            const profiles = await invoke<Profile[]>("save", {
              ...args,
              name: name.trim(),
            });
            set({ ...d, profiles });
            close();
            toast("Профиль сохранён");
          }}
        >
          <p>Копия будет включать правки из очереди.</p>
          <input
            id="name"
            aria-label="Название профиля"
            value={name}
            onChange={(e) => title(e.target.value)}
            maxLength={60}
            placeholder="Название профиля"
          />
        </Dialog>
      )}
      {dialog === "launch" && (
        <Dialog
          title="Запустить без изменений?"
          close={close}
          action="start"
          label="Запустить"
          submit={launch}
        >
          Правки останутся в очереди до закрытия приложения.
        </Dialog>
      )}
      {dialog === "refresh" && (
        <Dialog
          title="Перечитать файлы?"
          close={close}
          action="reload"
          label="Обновить"
          submit={refresh}
        >
          Очередь правок будет очищена.
        </Dialog>
      )}
      {dialog === "review" && (
        <Dialog
          title={restore ? "Восстановление профиля" : "Проверка изменений"}
          close={close}
          disabled={!!d.stats.blocked}
          action="apply"
          label="Применить"
          submit={async () => {
            const after = await invoke<Data>("apply", {
              ...args,
              restore: restore?.id ?? null,
              scope: restore?.scope ?? "both",
            });
            set(after);
            reset();
            close();
            toast("Настройки записаны");
          }}
        >
          <p>
            Сначала сохраним резервную копию.{" "}
            {restore && !!n && "Правки в очереди будут сброшены."}
          </p>
          {d.stats.blocked && <p role="alert">Закройте {d.stats.blocked}</p>}
          <Diff before={base} after={restore?.view ?? current} />
        </Dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <>
    <App />
    <Notifications />
  </>,
);
