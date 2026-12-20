import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ArrowRight } from "lucide-react";
import {
  type Data,
  type View,
  type Values,
  type Profile,
  fields,
  date,
  nice,
  toast,
} from "./ui";
import { Button } from "./components/ui/button";
import { Dialog, useTask } from "./common";
export type Patch = { cfg: Values; binds: Values };
export type Restore = { id: string; scope: string; view: View };
function differences(a: Patch, b: Patch) {
  return (["cfg", "binds"] as const).flatMap((file) =>
    [...new Set([...Object.keys(a[file]), ...Object.keys(b[file])])]
      .filter((k) => (a[file][k] ?? "") !== (b[file][k] ?? ""))
      .map((k) => ({
        file,
        k,
        label: file === "binds" ? "bind " + k : (fields[k]?.[0] ?? k),
        old: nice(a[file][k]),
        value: b[file][k] ?? "",
      })),
  );
}
export function Diff({ before, after }: { before: Patch; after: Patch }) {
  const rows = differences(before, after);
  return (
    <>
      {rows.length ? (
        rows.map((r) => (
          <div key={r.file + r.k} className="diff">
            <strong>{r.label}</strong>
            <span>{r.old}</span>
            <ArrowRight />
            <em>{nice(r.value || undefined)}</em>
          </div>
        ))
      ) : (
        <p>Значения совпадают. Форматирование файлов может отличаться.</p>
      )}
    </>
  );
}
type Favorites = { current: string | null; backups: string[] };
function FavoritesPanel() {
  const [fav, set] = useState<Favorites>(),
    [ask, show] = useState(""),
    { busy, run } = useTask();
  async function operate(op: string, id: string | null = null) {
    set(
      await invoke<Favorites>("favorites", {
        op,
        expected: fav?.current ?? null,
        id,
      }),
    );
    show("");
  }
  return (
    <div className="block">
      <div className="wrap">
        <Button
          data-act="favlist"
          disabled={busy}
          onClick={() => run(() => operate("list"))}
        >
          {fav ? "Обновить избранное" : "Избранные серверы"}
        </Button>
        {fav && (
          <Button
            data-act="favbackup"
            disabled={busy || !fav.current}
            onClick={() => run(() => operate("backup"))}
          >
            Создать копию
          </Button>
        )}
      </div>
      {fav && <p>Копии favorites.cfg хранятся отдельно от профилей.</p>}
      {fav?.backups.map((id) => (
        <div className="row" key={id}>
          <span>
            {date(+id.slice(0, 13))} · {id.slice(14, 22)}
          </span>
          {id.slice(14) === fav.current ? (
            "Совпадает с игрой"
          ) : (
            <Button onClick={() => show(id)}>Вернуть</Button>
          )}
        </div>
      ))}
      {ask && (
        <Dialog
          title="Вернуть избранные серверы?"
          close={() => show("")}
          label="Вернуть"
          action="favrestore"
          submit={() => operate("restore", ask)}
        >
          Перед заменой сохраним копию существующего файла.
        </Dialog>
      )}
    </div>
  );
}
export function Profiles({
  d,
  update,
  review,
  pick,
  current,
}: {
  d: Data;
  update: (d: Data) => void;
  review: (r: Restore) => void;
  pick: (v: Patch) => void;
  current: Patch;
}) {
  const { busy, run } = useTask(),
    [view, set] = useState<View>(),
    [chosen, choose] = useState<number[]>([]);
  async function archive(p: Profile, undo: boolean) {
    const profiles = await invoke<Profile[]>("archive_profile", {
      id: p.id,
      undo,
    });
    update({
      ...d,
      profiles,
      archive: undo
        ? d.archive.filter((x) => x.id !== p.id)
        : [p, ...d.archive],
    });
  }
  async function open(id: string, scope: string) {
    const v = await invoke<View>("preview", { id });
    if (scope === "pick") {
      choose([]);
      set(v);
      return;
    }
    if (scope === "cfgonly") v.binds = d.view.binds;
    if (scope === "bindonly") v.cfg = d.view.cfg;
    review({ id, scope, view: v });
  }
  const rows = view
    ? differences(current, view).filter(
        (r) =>
          r.file === "binds" ||
          (Object.hasOwn(fields, r.k) && r.k in d.view.cfg && r.k in view.cfg),
      )
    : [];
  return (
    <>
      <FavoritesPanel />
      <h3>Профили и копии · {d.profiles.length}</h3>
      <p className="path">{d.base}</p>
      {!d.profiles.length && (
        <p>Сохраните первый профиль с текущими настройками и биндами.</p>
      )}
      {d.profiles.map((p) => (
        <div className="block" key={p.id}>
          <div className="line">
            <strong>{p.name}</strong>
            <small>
              {date(+p.id)} ·{" "}
              {p.revision === d.view.revision
                ? "Совпадает с игрой"
                : p.revision.slice(0, 8)}
            </small>
          </div>
          <div className="wrap">
            {[
              ["compare", "Оба файла"],
              ["cfgonly", "Только настройки"],
              ["bindonly", "Только бинды"],
              ["pick", "Выбрать параметры"],
            ].map(([a, label]) => (
              <Button
                key={a}
                data-act={a + ":" + p.id}
                disabled={busy}
                onClick={() =>
                  run(() => open(p.id, a === "compare" ? "both" : a))
                }
              >
                {label}
              </Button>
            ))}
            <Button
              data-act={"archive:" + p.id}
              disabled={busy}
              onClick={() => run(() => archive(p, false))}
            >
              В архив
            </Button>
          </div>
        </div>
      ))}
      {!!d.archive.length && <h3>Архив</h3>}
      {d.archive.map((p) => (
        <div className="row" key={p.id}>
          {p.name} · {date(+p.id)}
          <Button
            disabled={busy}
            data-act={"unarchive:" + p.id}
            onClick={() => run(() => archive(p, true))}
          >
            Вернуть
          </Button>
        </div>
      ))}
      {view && (
        <Dialog
          title="Выберите параметры"
          label="В очередь"
          action="picked"
          close={() => set(undefined)}
          disabled={!chosen.length}
          submit={() => {
            const patch: Patch = { cfg: {}, binds: {} };
            for (const i of chosen) {
              const r = rows[i];
              patch[r.file][r.k] = r.value;
            }
            pick(patch);
            set(undefined);
            toast("Добавлено в очередь");
          }}
        >
          {!rows.length && <p>Нет отличий среди доступных параметров.</p>}
          {rows.map((r, i) => (
            <label className="choice" key={r.file + r.k}>
              <input
                type="checkbox"
                checked={chosen.includes(i)}
                onChange={(e) =>
                  choose(
                    e.target.checked
                      ? [...chosen, i]
                      : chosen.filter((j) => i !== j),
                  )
                }
              />
              <span>
                {r.label}
                <small>
                  {r.old} → {nice(r.value || undefined)}
                </small>
              </span>
            </label>
          ))}
        </Dialog>
      )}
    </>
  );
}
