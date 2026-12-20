import { useState, useRef } from "react";
import { Button } from "./components/ui/button";
import { Dialog } from "./common";
import { commands, keyboardRows, labels, library } from "./binds";
import { type Values } from "./ui";
import {
  Trash2,
  Pencil,
  RotateCcw,
  MoveUp,
  MoveDown,
  Plus,
} from "lucide-react";
type Stage = { enabled: boolean; value: string };
function build(stages: Stage[]) {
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
              .map((c) => '"' + c.trim() + '"')
              .join(" ")
          : v,
      )
      .join(";")
  );
}
function Editor({
  initial,
  all,
  save,
  close,
}: {
  initial: string;
  all: Values;
  save: (k: string, v: string) => void;
  close: () => void;
}) {
  const raw = all[initial] || "";
  const [key, set] = useState(initial),
    [search, find] = useState(""),
    [steps, update] = useState<Stage[]>(() =>
      (raw.startsWith("~") && !raw.includes('"')
        ? raw.slice(1).split(";")
        : [raw]
      ).map((value) => ({ value, enabled: true })),
    );
  const active = useRef(0),
    drag = useRef(-1);
  function patch(j: number, data: Partial<Stage>) {
    const copy = steps.map((s, i) => (i === j ? { ...s, ...data } : s));
    if (copy.some((s) => s.enabled)) update(copy);
  }
  function move(i: number, j: number) {
    if (i < 0 || j < 0 || i >= steps.length || j >= steps.length) return;
    const copy = steps.slice();
    copy.splice(j, 0, ...copy.splice(i, 1));
    active.current = j;
    update(copy);
  }
  function add(name: string) {
    const j = active.current;
    patch(j, {
      value: [steps[j].value.trim().replace(/;+$/, ""), library[name]]
        .filter(Boolean)
        .join(";"),
    });
  }
  const value = build(steps);
  return (
    <Dialog
      title={initial ? "Изменить бинд" : "Новый бинд"}
      label="В очередь"
      action="bindok"
      close={close}
      submit={() => {
        const k = key.trim().toLowerCase();
        if (
          !/^([a-z0-9_]+|\[[a-z0-9_]+(\+[a-z0-9_]+)+\])$/.test(k) ||
          k in Object.prototype ||
          k.length > 96 ||
          !value ||
          /[\r\n\t]/.test(value) ||
          value.length > 8192
        )
          throw Error("Проверьте клавишу и команды этапов");
        if (!initial && all[k])
          throw Error("Клавиша занята. Откройте её в списке.");
        save(k, value);
        close();
      }}
    >
      <label>
        Клавиша или сочетание
        <input
          id="key"
          readOnly={!!initial}
          placeholder="f7 или [leftshift+k]"
          value={key}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="line">
        <strong>Этапы по нажатию</strong>
        <Button
          data-act="stage"
          onClick={() => {
            active.current = steps.length;
            update([...steps, { enabled: true, value: "" }]);
          }}
        >
          <Plus />
          Добавить этап
        </Button>
      </div>
      {steps.map((s, j) => (
        <div
          className="stage"
          key={j}
          draggable
          onDragStart={() => (drag.current = j)}
          onDragEnd={() => (drag.current = -1)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            move(drag.current, j);
          }}
        >
          <input
            aria-label={"Включить этап " + (j + 1)}
            data-enable={j}
            type="checkbox"
            checked={s.enabled}
            disabled={steps.length === 1}
            onChange={(e) => patch(j, { enabled: e.target.checked })}
          />
          <input
            aria-label={"Команды этапа " + (j + 1)}
            data-stage={j}
            type="text"
            value={s.value}
            onFocus={() => (active.current = j)}
            onChange={(e) => patch(j, { value: e.target.value })}
          />
          <Button
            className="plain"
            data-act={"up:" + j}
            aria-label="Выше"
            disabled={!j}
            onClick={() => move(j, j - 1)}
          >
            <MoveUp />
          </Button>
          <Button
            className="plain"
            aria-label="Ниже"
            disabled={j === steps.length - 1}
            onClick={() => move(j, j + 1)}
          >
            <MoveDown />
          </Button>
          <Button
            aria-label="Удалить этап"
            className="plain"
            disabled={steps.length === 1}
            onClick={() => {
              active.current = 0;
              const copy = steps.filter((_, i) => i !== j);
              if (!copy.some((s) => s.enabled))
                copy[0] = { ...copy[0], enabled: true };
              update(copy);
            }}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      <p>Выберите строку и добавьте команду. Этапы можно перетаскивать.</p>
      <input
        id="find-template"
        aria-label="Поиск команды"
        placeholder={"Поиск по " + Object.keys(library).length + " командам"}
        value={search}
        onChange={(e) => find(e.target.value)}
      />
      <div id="templates">
        {Object.entries(commands).map(([name, map], i) => {
          const entries = Object.entries(map).filter(([k, v]) =>
            (k + v).toLowerCase().includes(search.toLowerCase()),
          );
          return (
            !!entries.length && (
              <details key={name} open={!!search || i === 0}>
                <summary>
                  {name} · {entries.length}
                </summary>
                <div className="wrap">
                  {entries.map(([k, v]) => (
                    <Button
                      key={k}
                      title={v}
                      data-act={"add:" + k}
                      onClick={() => add(k)}
                    >
                      {k}
                    </Button>
                  ))}
                </div>
              </details>
            )
          );
        })}
      </div>
      <pre id="out">{value || "Заполните включённые этапы"}</pre>
    </Dialog>
  );
}
export function Keys({
  q,
  base,
  draft,
  queue,
}: {
  q: string;
  base: Values;
  draft: Values;
  queue: (x: Values) => void;
}) {
  const [edit, open] = useState<string>();
  const all = { ...base, ...draft },
    save = (k: string, v: string) => queue({ [k]: v });
  const rows = Object.entries(all).filter(([k, v]) =>
    (k + " " + v).toLowerCase().includes(q),
  );
  return (
    <>
      <div className="line">
        <p>{Object.values(all).filter(Boolean).length} назначений в keys.cfg</p>
        <Button data-act="newbind" className="primary" onClick={() => open("")}>
          <Plus />
          Создать бинд
        </Button>
      </div>
      {!q && (
        <details className="keyboard" open>
          <summary>Клавиатура и мышь · подсвечены занятые клавиши</summary>
          {keyboardRows.map((row) => (
            <div key={row}>
              {row.split(" ").map((k) => (
                <Button
                  key={k}
                  title={all[k] || k}
                  className={k in draft ? "pending" : all[k] ? "bound" : ""}
                  onClick={() => open(k)}
                >
                  {labels[k] || k.toUpperCase()}
                </Button>
              ))}
            </div>
          ))}
        </details>
      )}
      <div className="panel">
        {rows.length ? (
          rows.map(([k, v]) => (
            <div className={"row " + (k in draft ? "changed" : "")} key={k}>
              <kbd>{k}</kbd>
              <code>{v || "Будет удалён"}</code>
              <div className="actions">
                {k in draft && (
                  <Button
                    aria-label={"Отменить " + k}
                    className="plain"
                    onClick={() => save(k, base[k] ?? "")}
                  >
                    <RotateCcw />
                  </Button>
                )}
                <Button
                  aria-label={"Изменить " + k}
                  className="plain"
                  onClick={() => open(k)}
                >
                  <Pencil />
                </Button>
                {v && (
                  <Button
                    aria-label={"Удалить " + k}
                    className="plain"
                    onClick={() => save(k, "")}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            </div>
          ))
        ) : (
          <p>Бинды не найдены</p>
        )}
      </div>
      {edit !== undefined && (
        <Editor
          initial={edit}
          all={all}
          save={save}
          close={() => open(undefined)}
        />
      )}
    </>
  );
}
