export type Snapshot = {
  id: string;
  at: number;
  stats: Record<string, number>;
};
export const read = (): Snapshot[] =>
  JSON.parse(localStorage.optimirusterPlayers || "[]");
export async function ingest(files: FileList) {
  const batch = [...files];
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
  return all;
}
