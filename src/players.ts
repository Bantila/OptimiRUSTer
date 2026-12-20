import { el, esc, button as b, date, toast, icons } from "./ui";
type Snapshot = { id: string; at: number; stats: Record<string, number> };
const read = (): Snapshot[] =>
  JSON.parse(localStorage.optimirusterPlayers || "[]");
let metric = "",
  player = "";
export function players() {
  const all = read(),
    ids = [...new Set(all.map((r) => r.id))];
  if (!ids.includes(player)) player = ids[0];
  const metrics = [...new Set(all.flatMap((s) => Object.keys(s.stats)))].sort();
  if (!metrics.includes(metric)) metric = metrics[0];
  const latest = ids
    .map((id) => all.find((r) => r.id === id)!)
    .filter((r) => metric in r.stats)
    .sort((a, b) => b.stats[metric] - a.stats[metric]);
  const entries = all.filter((r) => r.id === player && metric in r.stats);
  const peak = Math.max(1, ...entries.map((r) => Math.abs(r.stats[metric])));
  const select = (key: string, name: string, opts: string[], choice: string) =>
    `<label>${name}<select id="${key}">${opts.map((v) => `<option ${choice === v ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
  return `<div class="block"><h3>Локальная статистика</h3><p>Импортируйте JSON для Rust в формате Steam GetUserStatsForGame. Сохраняются SteamID, время импорта и числовые показатели. До 100 снимков на этом ПК.</p>
 <input id="import" type="file" accept=".json,application/json" hidden multiple>${b("import", "Добавить снимки", "Plus", "primary")}</div>
 ${
   all.length
     ? `<div class="grid">${select("metric", "Показатель", metrics, metric)}${select("player", "SteamID", ids, player)}</div>
 <div class="grid"><div><h3>Рейтинг по последнему снимку</h3><div class="panel">${latest.map((r, j) => `<div class="row"><code>${j + 1}. ${r.id}</code><strong>${r.stats[metric]}</strong></div>`).join("") || "<p>Нет значения в последних снимках</p>"}</div></div>
 <div><h3>История игрока</h3><div class="panel">${entries.map((r) => `<div class="row"><div class="bar">${date(r.at)}<progress value="${Math.abs(r.stats[metric])}" max="${peak}"></progress></div><strong>${r.stats[metric]}</strong></div>`).join("") || "<p>Нет значений для этого игрока</p>"}</div></div></div>`
     : ""
 }`;
}
function show() {
  if (el("#import")) {
    el("article").innerHTML = players();
    icons();
  }
}
document.addEventListener("change", async (ev) => {
  const t = ev.target as HTMLInputElement;
  if (t.id === "metric") {
    metric = t.value;
    show();
  }
  if (t.id === "player") {
    player = t.value;
    show();
  }
  if (t.id !== "import" || !t.files?.length) return;
  try {
    const batch = [...t.files];
    if (batch.length > 100) throw Error("Выберите до 100 файлов");
    const all = read();
    for (const file of batch) {
      if (file.size > 2_000_000) throw Error("Файл больше 2 МБ");
      const obj = JSON.parse(await file.text()).playerstats;
      if (
        !obj ||
        typeof obj.steamID !== "string" ||
        !/^\d{17}$/.test(obj.steamID) ||
        !Array.isArray(obj.stats) ||
        !/^(rust|252490)$/i.test(String(obj.gameName ?? obj.appid ?? ""))
      )
        throw Error("Ожидается playerstats со SteamID и gameName Rust");
      const stats: Record<string, number> = Object.create(null);
      for (const item of obj.stats) {
        if (
          typeof item?.name === "string" &&
          /^[\w. -]{1,80}$/.test(item.name) &&
          !(item.name in Object.prototype) &&
          Number.isFinite(item.value)
        )
          stats[item.name] = item.value;
      }
      if (!Object.keys(stats).length) throw Error("Нет числовых показателей");
      all.unshift({ id: obj.steamID, at: Date.now(), stats });
    }
    localStorage.optimirusterPlayers = JSON.stringify(all.slice(0, 100));
    player = all[0].id;
    show();
    toast("Добавлено снимков • " + batch.length);
  } catch (e) {
    toast(e);
    t.value = "";
  }
});
