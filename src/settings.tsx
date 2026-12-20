import { useState, type CSSProperties } from "react";
import {
  Crosshair,
  RotateCcw,
  Gauge,
  SlidersHorizontal,
  Eye,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { fields, groups, preset, presets, type Values } from "./ui";
import { aim } from "./aim";
import { Scenery } from "./common";
function Sight({ v, moving }: { v: Values; moving: boolean }) {
  const num = (key: string) =>
    Math.min(50, Math.max(0, Number(v["crosshair." + key]) || 0));
  const col = (key: string) =>
    /^#[0-9a-f]{6}$/i.test(v["crosshair." + key])
      ? v["crosshair." + key]
      : "#ffffff";
  const gap =
      num("line_gap") +
      (moving && v["crosshair.dynamic_spacing"] === "True"
        ? 6 * num("dynamic_spacing_scale")
        : 0),
    w = num("line_thickness"),
    dot = num("dot_size") / 2;
  return (
    <div id="target">
      <svg viewBox="-70 -70 140 140">
        {v["client.crosshair"] !== "False" && (
          <g
            fill={col("fill_color")}
            fillOpacity={num("fill_opacity")}
            stroke={col("outline_color")}
            strokeWidth={
              v["crosshair.outline"] === "True" ? num("outline_thickness") : 0
            }
            strokeOpacity={num("outline_opacity")}
          >
            {(num("style") === 1
              ? []
              : num("style") === 2
                ? [0, 90, 180]
                : [0, 90, 180, 270]
            ).map((deg) => (
              <rect
                key={deg}
                transform={"rotate(" + deg + ")"}
                x={gap}
                y={-w / 2}
                width={num("line_length")}
                height={w}
              />
            ))}
            {num("dot_shape") === 1 ? (
              <rect x={-dot} y={-dot} width={dot * 2} height={dot * 2} />
            ) : (
              <circle r={dot} />
            )}
          </g>
        )}
      </svg>
    </div>
  );
}
function Setting({
  id,
  v,
  changed,
  set,
}: {
  id: string;
  v: string;
  changed: boolean;
  set: (v?: string) => void;
}) {
  const [label, min, max, step] = fields[id],
    [draft, edit] = useState<string>();
  const props = { "data-key": id, "aria-label": String(label) };
  return (
    <div className={"row " + (changed ? "changed" : "")}>
      <div>
        {label}
        <small>{id}</small>
      </div>
      <div className="controls">
        {min === undefined ? (
          <input
            type="checkbox"
            {...props}
            checked={v === "True"}
            onChange={(e) => set(e.target.checked ? "True" : "False")}
          />
        ) : min === "color" ? (
          <input
            type="color"
            {...props}
            value={v}
            onChange={(e) => set(e.target.value.toUpperCase())}
          />
        ) : (
          <>
            <input
              type="range"
              {...props}
              min={min}
              max={max}
              step={step}
              value={v}
              onChange={(e) => set(e.target.value)}
              style={
                {
                  "--pct":
                    Math.max(
                      0,
                      Math.min(
                        100,
                        ((+v - Number(min)) * 100) /
                          (Number(max) - Number(min)),
                      ),
                    ) + "%",
                } as CSSProperties
              }
            />
            <input
              type="number"
              data-num={id}
              aria-label={"Значение • " + label}
              min={min}
              max={max}
              step={step === 1 ? 1 : "any"}
              value={draft ?? v}
              onChange={(e) => {
                edit(e.target.value);
                if (e.target.value && e.target.validity.valid)
                  set(String(+e.target.value));
              }}
              onBlur={() => edit(undefined)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
            />
          </>
        )}
        <Button
          aria-label={"Отменить • " + label}
          className="plain undo"
          onClick={() => set()}
        >
          <RotateCcw />
        </Button>
      </div>
    </div>
  );
}
export function Settings({
  page,
  q,
  base,
  draft,
  queue,
}: {
  page: number;
  q: string;
  base: Values;
  draft: Values;
  queue: (x: Values) => void;
}) {
  const [tab, select] = useState(0),
    [bg, scene] = useState(1),
    [move, motion] = useState(false);
  const list = Object.keys(groups).slice(
    page === 0 ? 0 : page === 1 ? 3 : 6,
    page === 0 ? 3 : page === 1 ? 6 : 7,
  );
  const content = list.flatMap((group, j) => {
    if (!q && tab !== j) return [];
    const keys = Object.keys(groups[group]).filter(
      (k) =>
        Object.hasOwn(base, k) &&
        (k + " " + fields[k][0]).toLowerCase().includes(q),
    );
    return keys.length
      ? [
          <div key={group}>
            {q && <h3>{group}</h3>}
            <div className="panel">
              {keys.map((k) => (
                <Setting
                  key={k}
                  id={k}
                  v={draft[k] ?? base[k]}
                  set={(v) => queue({ [k]: v ?? base[k] })}
                  changed={k in draft}
                />
              ))}
            </div>
          </div>,
        ]
      : [];
  });
  const rows = content.length ? (
    content
  ) : (
    <p className="empty">Нет подходящих параметров в client.cfg</p>
  );
  if (page === 3)
    return (
      <div className="split">
        <div>{rows}</div>
        <div className="sticky">
          <div className="sight">
            <Scenery theme={bg} />
            <Sight v={{ ...base, ...draft }} moving={move} />
          </div>
          <label>
            Фон прицела
            <select
              id="backdrop"
              value={bg}
              onChange={(e) => scene(+e.target.value)}
            >
              {[
                "Закат",
                "Дозор",
                "Перевал",
                "Полигон",
                "Тундра",
                "Ночь",
                "Пустыня",
                "Туман",
              ].map((n, j) => (
                <option key={n} value={j}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="choice">
            <input
              id="movement"
              type="checkbox"
              checked={move}
              onChange={(e) => motion(e.target.checked)}
            />
            Зазор при движении
          </label>
          <p>Условная схема. Реальный зазор зависит от оружия.</p>
          <div className="wrap">
            {[
              "Точка",
              "Тонкий",
              "Контраст",
              "Т-образный",
              "Бирюза",
              "Рубин",
            ].map((v, j) => (
              <Button key={v} onClick={() => queue(aim(String(j)))}>
                {v}
              </Button>
            ))}
          </div>
        </div>
      </div>
    );
  return (
    <>
      {page === 0 && !q && (
        <div className="presets">
          {presets.map((name, j) => {
            const Icon = [Gauge, SlidersHorizontal, Eye, Crosshair][j];
            return (
              <Button
                data-act={"preset:" + j}
                key={name}
                onClick={() => queue(preset(j))}
              >
                <Scenery theme={j} />
                <div>
                  <Icon />
                  <strong>{name}</strong>
                </div>
              </Button>
            );
          })}
        </div>
      )}
      {!q && (
        <div className="tabs">
          {list.map((name, j) => (
            <Button
              key={name}
              data-act={"tab:" + j}
              aria-pressed={tab === j}
              className={tab === j ? "selected" : ""}
              onClick={() => select(j)}
            >
              {name}
            </Button>
          ))}
        </div>
      )}
      {rows}
    </>
  );
}
