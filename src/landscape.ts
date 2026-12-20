// Three original landscapes for the presets. No game assets.
export function landscape(canvas: HTMLCanvasElement, theme: number) {
  const ctx = canvas.getContext("2d")!;
  canvas.width = 900;
  canvas.height = 320;
  let seed = 6725 + theme * 17;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const [top, sky, sun, far, mid, near, ink] = [
    [
      "#733c37",
      "#fab75d",
      "#fff3ba",
      "#bb6141",
      "#934434",
      "#532f2a",
      "#291e21",
    ],
    [
      "#476562",
      "#edca8d",
      "#fff4ba",
      "#8b9985",
      "#476664",
      "#243f43",
      "#14272d",
    ],
    [
      "#42557a",
      "#f7b19c",
      "#ffe2d6",
      "#988699",
      "#58597a",
      "#343b59",
      "#20273e",
    ],
    [
      "#733c37",
      "#fab75d",
      "#fff3ba",
      "#bb6141",
      "#934434",
      "#532f2a",
      "#291e21",
    ],
    [
      "#6599ba",
      "#e5f7ff",
      "#ffffff",
      "#92b6d1",
      "#5785aa",
      "#275575",
      "#173149",
    ],
    [
      "#0b102c",
      "#484682",
      "#eeeefd",
      "#393767",
      "#2a2850",
      "#181937",
      "#0b0e1c",
    ],
    [
      "#e88652",
      "#ffe493",
      "#fff6da",
      "#db9a64",
      "#b66849",
      "#753e2c",
      "#38271f",
    ],
    [
      "#77887e",
      "#e8e4d7",
      "#fffdf0",
      "#b1b8aa",
      "#899a8e",
      "#566c62",
      "#364d45",
    ],
  ][theme];
  function path(points: number[], color: string, stroke = 0) {
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2)
      ctx.lineTo(points[i], points[i + 1]);
    if (stroke) {
      ctx.strokeStyle = color;
      ctx.lineWidth = stroke;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
  const rect = (x: number, y: number, w: number, h: number, c = ink) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  const grad = ctx.createLinearGradient(0, -40, 0, 215);
  grad.addColorStop(0, top);
  grad.addColorStop(1, sky);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 900, 320);
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(theme === 1 ? 700 : 580, 118, theme === 0 ? 73 : 57, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 32; i++) {
    const x = r() * 1000,
      y = r() * 125 + 24;
    path([x, y, x + r() * 240, y, x + 62, y - r() * 6], sky + "6b");
  }
  function pine(x: number, y: number, h: number, c: string) {
    rect(x - h * 0.014, y - h, h * 0.028, h, c);
    for (let j = 0; j < 9; j++) {
      const w = h * (0.04 + j * 0.018),
        a = y - h + j * h * 0.085;
      path(
        [
          x,
          a - h * 0.06,
          x - w,
          a + h * 0.21,
          x,
          a + h * 0.16,
          x + w,
          a + h * 0.21,
        ],
        c,
      );
    }
  }
  for (let i = 0; i < 3; i++) {
    const c = [far, mid, near][i],
      p = [0, 320];
    let noise = 0;
    for (let x = 0; x <= 900; x += 3) {
      noise = noise * 0.91 + (r() - 0.5) * 8;
      const y =
        154 +
        i * 49 +
        35 * Math.sin(x / 107 + i * 4 + theme) +
        12 * Math.cos(x / 37) +
        noise;
      p.push(x, y);
      if (i && r() < 0.36) pine(x, y + 6, 10 + r() ** 3 * 40, c);
    }
    path([...p, 900, 320], c);
  }
  if (theme === 3) {
    ctx.fillStyle = "#712e3144";
    ctx.fillRect(0, 0, 900, 320);
    ctx.strokeStyle = sun;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(585, 119, 95, 0, Math.PI * 2);
    ctx.stroke();
    for (const n of [-1, 1]) {
      path([585 + 60 * n, 119, 585 + 120 * n, 119], sun, 5);
      path([585, 119 + 60 * n, 585, 119 + 120 * n], sun, 5);
    }
  } else if (theme === 0 || theme === 5 || theme === 6) {
    for (const [x, y, k] of [
      [450, 102, 0.72],
      [712, 32, 1],
    ]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k, k);
      for (const s of [-1, 1]) {
        path([0, 0, s * 13, 57, s * 10, 115, s * 43, 261], ink, 6);
        for (let j = 0; j < 3; j++) {
          const y = 40 + j * 34,
            w = 45 + j * 14;
          path([0, y - 18, w * s, y, 0, y + 3], ink);
          rect(w * s - 2, y, 4, 12);
          ctx.beginPath();
          ctx.moveTo(w * s, y + 12);
          ctx.quadraticCurveTo(-150, 180 + y, -500, y - 34);
          ctx.strokeStyle = ink;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        for (let j = 0; j < 5; j++)
          path(
            [s * (10 + j * 5), 100 + j * 29, -s * (14 + j * 5), 128 + j * 29],
            ink,
            3,
          );
      }
      ctx.restore();
    }
  } else if (theme === 1 || theme === 7) {
    rect(561, 90, 80, 54);
    rect(548, 87, 107, 9);
    rect(544, 132, 116, 8);
    for (let i = 0; i < 5; i++) rect(568 + i * 14, 101, 10, 14, sky);
    rect(579, 37, 4, 52);
    rect(627, 61, 3, 28);
    for (let j = 0; j < 3; j++) {
      path([563, 141 + j * 44, 639, 184 + j * 44], ink, 7);
      path([639, 141 + j * 44, 563, 184 + j * 44], ink, 7);
    }
    rect(561, 140, 8, 145);
    rect(635, 140, 8, 145);
  } else {
    ctx.save();
    ctx.translate(687, 116);
    path([-5, 0, -12, 165, 11, 165, 5, 0], ink);
    for (let i = 0; i < 3; i++) {
      ctx.rotate((Math.PI * 2) / 3);
      path([0, 2, 18, -7, 109, -10, 110, -6, 20, 5, 0, 5], ink);
    }
    ctx.restore();
  }
  for (let x = 0; x <= 920; x += 5) {
    const y = 266 + 31 * Math.cos(x / 91 + 1);
    rect(x, y, 6, 100);
    if (r() < 0.4)
      pine(x, y + 14, (25 + r() * 135) * (x < 450 || x > 770 ? 1 : 0.27), ink);
  }
  const shade = ctx.createLinearGradient(0, 0, 750, 260);
  shade.addColorStop(0, "#0b1115cc");
  shade.addColorStop(0.68, "#09111b00");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 900, 320);
  const fade = ctx.createLinearGradient(0, 115, 0, 320);
  fade.addColorStop(0, "#0d141a00");
  fade.addColorStop(1, "#0d141aed");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 900, 320);
  const f = ctx.getImageData(0, 0, 900, 320);
  for (let i = 0; i < f.data.length; i += 4) {
    const d = (r() - 0.5) * 18;
    for (let j = 0; j < 3; j++) f.data[i + j] += d;
  }
  ctx.putImageData(f, 0, 0);
}
