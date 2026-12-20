import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import {
  readFileSync as read,
  writeFileSync as write,
  mkdirSync,
} from "node:fs";
import assert from "node:assert/strict";
import path from "node:path";
const test = process.argv.includes("--fixture");
const port = test ? 9437 : 9438;
const cwd = process.cwd(),
  cfg = ".local/test-game/cfg/";
const data = JSON.parse(read("src/settings.json", "utf8"));
const client =
  Object.values(data)
    .flatMap((group) =>
      Object.entries(group).map(
        ([k, [, min]]) =>
          k +
          ' "' +
          (min === "color" ? "#ffffff" : min === undefined ? "True" : min) +
          '"',
      ),
    )
    .join("\r\n") + '\r\nunknown "OK"\r\n';
const keys = "bind a +left\r\nbind w +forward\r\n";
if (test) {
  mkdirSync(cfg, { recursive: true });
  write(cfg + "client.cfg", client);
  write(cfg + "keys.cfg", keys);
  write(cfg + "favorites.cfg", "example-only");
}
const app = spawn(
  path.resolve(
    test ? ".local/optimiruster-test.exe" : "release/OptimiRUSTer.exe",
  ),
  [],
  {
    cwd,
    env: {
      ...process.env,
      OPTIMIRUSTER_READ_ONLY: "1",
      OPTIMIRUSTER_SMOKE: "1",
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=" + port,
      WEBVIEW2_USER_DATA_FOLDER: path.resolve(".local/wv" + port),
    },
    windowsHide: true,
  },
);
let browser, page;
try {
  const errors = [];
  for (let j = 0; j < 90 && !browser; j++) {
    if (app.exitCode != null) throw new Error("exit " + app.exitCode);
    await wait(180);
    try {
      await fetch("http://127.0.0.1:" + port + "/json/version");
      browser = await chromium.connectOverCDP("http://127.0.0.1:" + port);
    } catch {}
  }
  assert(browser);
  for (let j = 0; j < 50 && !page; j++) {
    await wait(150);
    page = browser
      .contexts()[0]
      .pages()
      .find((p) => p.url().includes("tauri.localhost"));
  }
  assert(page);
  page.on("pageerror", (err) => errors.push(String(err)));
  page.setDefaultTimeout(10000);
  const click = (act) =>
    page
      .locator('[data-act="' + act + '"]')
      .first()
      .click();
  const snap = (name) =>
    page.screenshot({
      path: ".local/" + (test ? "test-" : "") + name + ".png",
    });
  await page.locator(".presets").waitFor();
  const build = await page.locator(".game small").innerText();
  console.log(
    "build",
    build,
    "viewport",
    await page.evaluate(() => [innerWidth, innerHeight]),
  );
  assert.equal(test, build === "TEST");
  if (test)
    await page.evaluate(() => {
      localStorage.removeItem("optimiruster.series.v1");
      localStorage.removeItem("optimirusterRuns");
    });
  await snap("main");
  await page.locator("header input").fill("нет_такого_ключа_999999");
  await page.locator(".empty").waitFor();
  await page.locator("header input").fill("");
  await page.locator(".presets").waitFor();
  if (test && process.env.OPTIMI_AUDIT) {
    const { auditDom, focusStop } = await import(process.env.OPTIMI_AUDIT);
    for (const width of [375, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await snap("layout-" + width);
      console.log(
        width,
        JSON.stringify(await page.evaluate(auditDom)).slice(0, 600),
      );
    }
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press("Tab");
      const stop = await page.evaluate(focusStop);
      if (stop && !stop.visibleFocus) console.log("focus warning", stop.name);
    }
  }
  if (test) {
    const fov = page.locator('[data-num="graphics.fov"]');
    await fov.click();
    await fov.press("Control+a");
    await fov.pressSequentially("83");
    await fov.press("Tab");
    assert.equal(await fov.inputValue(), "83");
    await click("preset:1");
    await click("review");
    await page.locator(".diff").nth(5).waitFor();
    await snap("diff");
    assert(await page.getByRole("dialog", { name: /.+/ }).isVisible());
    await page.keyboard.press("Escape");
    await page.locator("dialog").waitFor({ state: "hidden" });
    await click("go:2");
    await snap("keyboard");
    await click("newbind");
    await page.locator("#key").pressSequentially("[leftalt+f11]");
    await click("add:Бег");
    await page.locator("#find-template").fill("Голос");
    await click("add:Голос");
    await click("stage");
    await page.locator("#find-template").fill("Чат");
    await click("add:Чат");
    assert.equal(
      await page.locator("#out").textContent(),
      '~meta.exec "forward" "sprint" "+voice";chat.open',
    );
    await click("up:1");
    assert(
      (await page.locator("#out").textContent()).startsWith("~chat.open;"),
    );
    await page.locator('[data-enable="0"]').click();
    await click("bindok");
    await click("review");
    await click("apply");
    await page.locator("dialog").waitFor({ state: "hidden" });
    assert(read(cfg + "client.cfg", "utf8").includes('graphics.fov "83"'));
    assert(
      read(cfg + "keys.cfg", "utf8").includes(
        "bind [leftalt+f11] forward;sprint;+voice",
      ),
    );
    await click("go:4");
    await click("favlist");
    await click("favbackup");
    await page
      .locator("article .block .row")
      .filter({ hasText: "Совпадает с игрой" })
      .first()
      .waitFor();
    const id = (
      await page
        .locator('[data-act^="compare:"]')
        .first()
        .getAttribute("data-act")
    ).split(":")[1];
    await click("pick:" + id);
    const choice = page
      .locator("label.choice")
      .filter({ hasText: "Поле зрения" })
      .locator("input");
    await choice.check();
    await click("picked");
    await page.locator("dialog").waitFor({ state: "hidden" });
    assert((await page.locator(".status").innerText()).includes("1"));
    await click("reset");
    await click("cfgonly:" + id);
    await click("apply");
    await page.locator("dialog").waitFor({ state: "hidden" });
    assert.equal(read(cfg + "client.cfg", "utf8"), client);
    assert(read(cfg + "keys.cfg", "utf8").includes("bind [leftalt+f11]"));
    await click("bindonly:" + id);
    await click("apply");
    await page.locator("dialog").waitFor({ state: "hidden" });
    assert.equal(read(cfg + "client.cfg", "utf8"), client);
    assert.equal(read(cfg + "keys.cfg", "utf8"), keys);
    console.log("restore OK");
    await click("save");
    await page.locator("#name").fill("Архив теста");
    await click("store");
    await page.getByText("Архив теста", { exact: false }).first().waitFor();
    const archive = await page
      .locator('[data-act^="archive:"]')
      .first()
      .getAttribute("data-act");
    await click(archive);
    await click("un" + archive);
    await page.locator('[data-act="' + archive + '"]').waitFor();
  }
  for (let j = 0; j < 15; j++) {
    await click("go:" + j);
    assert.equal(
      await page
        .locator("article")
        .evaluate((a) => a.scrollWidth <= a.clientWidth + 1),
      true,
      "overflow " + j,
    );
    if ([3, 5, 6].includes(j)) await snap("tab" + j);
    if (j === 3) {
      assert.equal(await page.locator("#backdrop option").count(), 8);
      await page.locator("#backdrop").selectOption("7");
      await page.locator("#movement").check();
    }
    if (j === 5) {
      assert(await page.locator("#stats").isVisible());
      await page
        .locator("[data-sensor],article p:has-text('Нет доступных показаний')")
        .first()
        .waitFor();
      if (test)
        assert(
          (await page.locator("[data-sensor]").first().innerText()).includes(
            "58",
          ),
        );
      console.log(
        "adaptors with sensors",
        await page.locator("[data-sensor]").count(),
      );
      await snap("sensors");
    }
    if (j === 6 && test) {
      await click("run");
      await page.locator('[data-act="report:0"]').waitFor();
      const metrics = await page.locator(".metrics").first().innerText();
      for (const v of ["88.5", "27.8", "10"])
        assert(metrics.includes(v), metrics);
      await page.locator(".adapter").first().waitFor();
      await click("report:0");
      console.log("fixture benchmark OK");
    }
    if (j === 9) {
      await snap("tools");
      const pick = async (id) =>
        page.locator('[data-tool-id="' + id + '"]').click();
      const back = async () => page.locator("#toolback").click();
      await pick("cost");
      await page.locator("#prices").fill("Тест;2;3,50");
      assert(
        (await page.locator(".sheet [role=status]").innerText()).includes(
          "7,00",
        ),
      );
      await page.locator("#inventory").setInputFiles({
        name: "inventory.json",
        mimeType: "application/json",
        buffer: Buffer.from(
          JSON.stringify({
            assets: [
              {
                appid: 252490,
                assetid: "23",
                classid: "42",
                instanceid: "0",
                amount: "4",
              },
            ],
            descriptions: [
              {
                appid: 252490,
                classid: "42",
                instanceid: "0",
                market_hash_name: "Тест",
              },
            ],
          }),
        ),
      });
      await page.locator("#valuation").waitFor();
      assert((await page.locator("#valuation").innerText()).includes("14.00"));
      await page.locator("#prices").fill("bad");
      assert(
        (await page.locator(".sheet [role=status]").innerText()).includes(
          "Проверьте",
        ),
      );
      await back();
      await pick("screen");
      await page
        .getByText("Основной монитор", { exact: false })
        .first()
        .waitFor();
      if (test) {
        await page.getByText("Проверить на мониторе").click();
        await page.getByText("Оставить до выхода").click();
        await page
          .getByText("До закрытия приложения", { exact: true })
          .waitFor();
        await page.getByText("Вернуть 1920", { exact: false }).click();
        await page.getByText("Проверить на мониторе").waitFor();
      }
      await back();
      await pick("calc1");
      await page.locator("#wall4").fill("1");
      assert((await page.locator("#raid").innerText()).includes("Ракеты · 4"));
      await back();
      await pick("calc2");
      await page.locator("#center").fill("XXXXXX");
      await page.locator("#neighbors").fill("GGGYYY GGGYYY");
      assert.equal(
        (await page.locator("#genes").textContent()).replaceAll(" ", ""),
        "GGGYYY",
      );
    }
    if (j === 12) {
      await page.getByText("Сейчас ·", { exact: false }).first().waitFor();
      await snap("optimizer");
      if (test) {
        await page.locator(".sheet select").last().selectOption("1");
        await page.getByText("Переключить схему").click();
        await page.getByText("Вернуть исходную", { exact: true }).click();
        await page.getByText("Сейчас · Экономия").waitFor();
        await page.locator("#fpsTarget").fill("12");
        await page.locator("[role=alert]").first().waitFor();
      }
    }
    if (j === 12 && test) {
      await page.locator("#fpsTarget").fill("360");
      await page.locator("#autoLaunch").check();
      await page.locator("#autoStart").click();
      await click("autoConfirm");
      for (let step = 0; step < 4; step++) {
        await page.locator("#autoMeasure").click();
        await page
          .locator(".series strong")
          .nth(step)
          .filter({ hasText: "88.5" })
          .waitFor();
        if (step < 3) {
          await page.locator("#autoMeasure").waitFor();
          const scale = ["1", "0.9", "0.75"][step];
          assert(
            read(cfg + "client.cfg", "utf8").includes(
              'graphics.renderscale "' + scale + '"',
            ),
          );
          assert.equal(read(cfg + "keys.cfg", "utf8"), keys);
        }
      }
      await page.getByText("Выбран профиль · Исходный профиль").waitFor();
      await snap("series");
      assert.equal(read(cfg + "client.cfg", "utf8"), client);
      await page.locator("#autoUndo").click();
      await click("autoConfirm");
      await page.locator("#autoStart").waitFor();
      await page.locator("#autoLaunch").uncheck();
      await page.locator("#autoStart").click();
      await click("autoConfirm");
      await page.locator("#autoPause").click();
      await page.locator("#autoMeasure").click();
      await page
        .locator(".series strong")
        .first()
        .filter({ hasText: "88.5" })
        .waitFor();
      await click("go:5");
      await click("go:12");
      assert.equal(read(cfg + "client.cfg", "utf8"), client);
      await page.locator("#autoPause").click();
      await click("autoConfirm");
      await page.locator("#autoMeasure").waitFor();
      assert.notEqual(read(cfg + "client.cfg", "utf8"), client);
      await page.locator("#autoUndo").click();
      await click("autoConfirm");
      await page.locator("#autoStart").waitFor();
      assert.equal(read(cfg + "client.cfg", "utf8"), client);
      await page.locator("#autoDuration").selectOption("60");
      await page.locator("#fpsTarget").fill("90");
      await page.locator("#autoStart").click();
      await click("autoConfirm");
      await page.locator("#autoMeasure").click();
      await page.getByText("Выбран профиль · Исходный профиль").waitFor();
      assert.equal(
        await page
          .locator(".series strong")
          .filter({ hasText: "100 FPS" })
          .count(),
        1,
      );
      assert.equal(read(cfg + "client.cfg", "utf8"), client);
      await page.locator("#autoFinish").click();
      await click("autoConfirm");
      await page.locator("#autoStart").waitFor();
      console.log("auto series, pause, resume, rollback, early stop OK");
    }
    if (j === 14) {
      await page.locator("#wtab3").waitFor();
      await snap("windows");
      if (test) {
        await page.locator("#gamingSet").click();
        await page.locator("#reviewWindows").click();
        await page.locator("dialog .reg").nth(2).waitFor();
        await click("commitWindows");
        await page.locator(".applied").nth(2).waitFor();
        await page.locator("#wtab3").click();
        await page.getByText("Вернуть значения").first().click();
        await click("commitWindows");
        await page.locator("dialog").waitFor({ state: "hidden" });
        await page.locator("#wtab0").click();
        await page.locator(".applied").first().waitFor({ state: "hidden" });
        console.log("registry fixture OK");
      }
    }
    if (j === 10 && test) {
      const json = JSON.stringify({
        playerstats: {
          steamID: "0".repeat(17),
          gameName: "Rust",
          stats: [{ name: "example", value: 98765 }],
        },
      });
      await page.locator("#import").setInputFiles({
        name: "test.json",
        mimeType: "application/json",
        buffer: Buffer.from(json),
      });
      await page.locator(".row strong").first().waitFor();
      assert.equal(
        await page.locator(".row strong").first().innerText(),
        "98765",
      );
    }
    if (j === 11) {
      assert.equal(await page.locator("#template option").count(), 17);
      await page.locator("#template").selectOption({ label: "Лиса" });
      await page.locator("#palette button").first().waitFor();
      await snap("print");
      await page
        .locator("#photo")
        .setInputFiles(test ? ".local/test-main.png" : ".local/main.png");
      await page.locator("#effect").selectOption({ index: 2 });
      await snap("art");
    }
    if (j === 7) {
      assert.equal(await page.locator(".cameras button").count(), 62);
      await page.locator("input[type=search]").fill("OILRIG2L3");
      assert.equal(await page.locator(".cameras button").count(), 2);
    }
  }
  await page.setViewportSize({ width: 940, height: 640 });
  if (test) {
    for (const scale of ["90", "110", "100"]) {
      await click("go:13");
      await page.locator("#uiScale").selectOption(scale);
      await click("go:0");
      assert(
        await page.evaluate(
          () =>
            document.querySelector("footer").getBoundingClientRect().bottom <=
              innerHeight + 1 &&
            document.body.scrollWidth <= document.body.clientWidth + 1,
        ),
        "zoom " + scale,
      );
    }
  }
  const activate = async (act, selected) => {
    const control = page.locator(`[data-act="${act}"]`);
    await control.press("Enter");
    await page.locator(`[data-act="${act}"]${selected}:focus`).waitFor();
  };
  for (let j = 14; j >= 0; j--) {
    await activate("go:" + j, '[aria-current="page"]');
    const overflow = await page.evaluate(() =>
      [
        ...document.querySelectorAll("body,header,article,footer,nav button"),
      ].some((e) => e.scrollWidth > e.clientWidth + 1),
    );
    assert(!overflow, "compact overflow " + j);
  }
  await activate("tab:1", '[aria-pressed="true"]');
  await page.keyboard.press("Tab");
  assert(await page.locator('[data-act="tab:2"]:focus').isVisible());
  console.log("compact navigation OK");
  assert.deepEqual(errors, []);
  console.log("smoke OK");
} catch (e) {
  console.error(e);
  if (page) {
    console.log((await page.locator("body").innerText()).slice(-800));
    await page.screenshot({ path: ".local/error.png" });
  }
  process.exitCode = 1;
} finally {
  await browser?.close();
  if (app.exitCode === null) app.kill();
}
