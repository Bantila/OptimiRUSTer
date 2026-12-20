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
  page.setDefaultTimeout(5000);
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
  await snap("main");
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
  assert((await page.locator("#out").textContent()).startsWith("~chat.open;"));
  await page.locator('[data-enable="0"]').click();
  await click("bindok");
  if (test) {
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
    const id = (
      await page
        .locator('[data-act^="compare:"]')
        .first()
        .getAttribute("data-act")
    ).split(":")[1];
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
  } else await click("reset");
  for (let j = 0; j < 12; j++) {
    await click("go:" + j);
    assert.equal(
      await page
        .locator("article")
        .evaluate((a) => a.scrollWidth <= a.clientWidth + 1),
      true,
      "overflow " + j,
    );
    if ([3, 5, 6].includes(j)) await snap("tab" + j);
    if (j === 5) console.log(await page.locator("article").innerText());
    if (j === 6 && test) {
      await click("run");
      await page.locator(".report").first().waitFor();
      const metrics = await page.locator(".metrics").first().innerText();
      for (const v of ["88.5", "27.8", "10"])
        assert(metrics.includes(v), metrics);
      console.log("fixture benchmark OK");
    }
    if (j === 9) {
      await page.locator(".calc summary").nth(1).click();
      await page.locator("#wall4").fill("1");
      assert((await page.locator("#raid").innerText()).includes("Ракеты · 4"));
      await page.locator(".calc summary").nth(2).click();
      await page.locator("#center").fill("XXXXXX");
      await page.locator("#neighbors").fill("GGGYYY GGGYYY");
      assert.equal(
        (await page.locator("#genes").textContent()).replaceAll(" ", ""),
        "GGGYYY",
      );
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
  const activate = async (act, selected) => {
    const control = page.locator(`[data-act="${act}"]`);
    await control.press("Enter");
    await page.locator(`[data-act="${act}"]${selected}:focus`).waitFor();
  };
  for (let j = 11; j >= 0; j--) {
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
