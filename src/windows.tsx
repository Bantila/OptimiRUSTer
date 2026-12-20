import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ShieldCheck, RefreshCw, History, Check } from "lucide-react";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Dialog, useTask } from "./common";
import { date, toast } from "./ui";
import { WindowsLinks } from "./workshop";
const labels: Record<string, [string, string]> = {
  game: ["Игровой режим", "Включить автоматический игровой режим Windows."],
  window: [
    "Оконные игры",
    "Включить оптимизацию показа. Сохранить прочие параметры DirectX.",
  ],
  dvr: [
    "Фоновая запись",
    "Выключить захват клипов Windows. Запись через Game Bar может стать недоступна.",
  ],
  mouse: [
    "Линейное движение мыши",
    "Убрать ускорение курсора Windows. Затрагивает рабочий стол.",
  ],
  background: [
    "Фоновые приложения",
    "Ограничить фоновые задачи Store. Возможны пропуски уведомлений.",
  ],
  menu: ["Задержка меню", "Раскрывать классические меню без задержки."],
  dark: ["Тёмное оформление", "Переключить приложения и интерфейс Windows."],
  left: ["Выравнивание слева", "Сместить кнопки панели задач Windows 11."],
  tasks: ["Представление задач", "Скрыть кнопку переключения рабочих столов."],
  widgets: ["Виджеты", "Скрыть кнопку на панели задач."],
  seconds: ["Секунды", "Вывести секунды в часах панели задач."],
  end: [
    "Завершение задач",
    "Добавить пункт принудительного завершения в меню панели задач Windows 11.",
  ],
  tips: ["Экран блокировки", "Скрыть подсказки на экране блокировки."],
  clock: ["24-часовое время", "Вывести время в формате 00–23."],
  bing: ["Поиск Bing", "Отключить интеграцию в старых версиях поиска Windows."],
  suggest: ["Рекомендации Пуска", "Скрыть предложения в меню Пуск."],
};
type Change = {
  group: string;
  path: string;
  name: string;
  before: string | number | null;
  after: string | number;
};
type Catalog = { items: Change[]; history: string[]; errors: string[] };
function Changes({ list }: { list: Change[] }) {
  return (
    <>
      {list.map((c) => (
        <div key={c.name} className="reg">
          <code>
            HKCU\{c.path}\{c.name}
          </code>
          <span>
            {c.before ?? "нет значения"} → {c.after}
          </span>
        </div>
      ))}
    </>
  );
}
export function Windows() {
  const [catalog, set] = useState<Catalog>(),
    [selected, pick] = useState<string[]>([]),
    [error, fail] = useState(""),
    [dialog, show] = useState(""),
    [tab, select] = useState(0);
  const { busy, run } = useTask();
  async function refresh() {
    fail("");
    pick([]);
    try {
      set(await invoke<Catalog>("tweak_list"));
    } catch (e) {
      fail(String(e));
      set(undefined);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  const items = catalog?.items ?? [],
    all = Object.keys(labels);
  const enabled = (id: string) =>
    items.some((c) => c.group === id) &&
    items.filter((c) => c.group === id).every((c) => c.before === c.after);
  const available = (id: string) =>
    !catalog?.errors.some((s) => s.startsWith(id + " ")) &&
    items.some((c) => c.group === id) &&
    !enabled(id);
  const chosen = items.filter((c) => selected.includes(c.group)),
    diff = chosen.filter((c) => c.before !== c.after);
  const sets = [
    all.slice(0, 4),
    all.slice(4, 6).concat(all.slice(12)),
    all.slice(6, 12),
  ];
  return (
    <>
      <Card className="sheet">
        <h2>
          <ShieldCheck />
          Настройки текущего пользователя
        </h2>
        <p>
          Перед записью сохраняем исходные значения. Часть настроек вступает в
          силу после повторного входа. Поддержка зависит от сборки Windows.
          Статус показывает состояние реестра.
        </p>
        <div className="wrap">
          <Button
            id="gamingSet"
            onClick={() => pick(["game", "window", "dvr"].filter(available))}
          >
            Выбрать игровой набор
          </Button>
          <Button disabled={busy} onClick={() => run(refresh)}>
            <RefreshCw />
            Обновить
          </Button>
          <Button
            id="reviewWindows"
            disabled={!diff.length || busy}
            className="primary"
            onClick={() => show("apply")}
          >
            Проверить · {diff.length}
          </Button>
        </div>
      </Card>
      {error ? (
        <p role="alert">{error}</p>
      ) : !catalog ? (
        <p role="status">Читаем параметры…</p>
      ) : (
        <>
          <div className="tabs">
            {["Игры", "Система", "Панель задач", "Откат"].map((s, i) => (
              <Button
                key={s}
                id={"wtab" + i}
                aria-pressed={i === tab}
                className={i === tab ? "selected" : ""}
                onClick={() => select(i)}
              >
                {s}
              </Button>
            ))}
          </div>
          {catalog.errors.map((e) => (
            <p role="alert" key={e}>
              {e}
            </p>
          ))}
          {tab === 3 ? (
            <div className="panel">
              {catalog.history.length ? (
                catalog.history.map((id) => (
                  <div key={id} className="row">
                    <div>
                      <History /> {date(+id)}
                      <small>{id}</small>
                    </div>
                    <Button onClick={() => show(id)}>Вернуть значения</Button>
                  </div>
                ))
              ) : (
                <p>Пока нет изменений для отката.</p>
              )}
            </div>
          ) : (
            <div className="panel">
              {sets[tab].map((id) => (
                <div className="row" key={id}>
                  <div>
                    {labels[id][0]}
                    <p>{labels[id][1]}</p>
                    <details>
                      <summary>Параметры</summary>
                      <Changes list={items.filter((c) => c.group === id)} />
                    </details>
                  </div>
                  {enabled(id) ? (
                    <span className="applied">
                      <Check />
                      Установлено
                    </span>
                  ) : (
                    <input
                      type="checkbox"
                      aria-label={labels[id][0]}
                      disabled={!available(id)}
                      checked={selected.includes(id)}
                      onChange={(e) =>
                        pick(
                          e.target.checked
                            ? [...selected, id]
                            : selected.filter((k) => k !== id),
                        )
                      }
                    />
                  )}
                </div>
              ))}
            </div>
          )}
          <WindowsLinks />
          {dialog && (
            <Dialog
              title={
                dialog === "apply"
                  ? "Изменения Windows"
                  : "Восстановление значений"
              }
              close={() => show("")}
              action="commitWindows"
              label={dialog === "apply" ? "Применить" : "Восстановить"}
              submit={async () => {
                if (dialog === "apply") await invoke("tweak_apply", { chosen });
                else await invoke("tweak_undo", { id: dialog });
                show("");
                await refresh();
                toast(
                  dialog === "apply"
                    ? "Параметры проверены. Копия доступна в разделе отката."
                    : "Исходные значения возвращены",
                );
              }}
            >
              {dialog === "apply" ? (
                <>
                  <p>
                    Изменения затронут учётную запись Windows. Откат доступен на
                    этой странице.
                  </p>
                  <Changes list={diff} />
                </>
              ) : (
                <p>
                  Вернуть значения до {date(+dialog)}? При конфликте с внешней
                  правкой откат остановится.
                </p>
              )}
            </Dialog>
          )}
        </>
      )}
    </>
  );
}
