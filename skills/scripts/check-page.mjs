#!/usr/bin/env node
/*
 * Opens a running page on a computer and a phone, in light and dark, and reports what is wrong with it.
 * It also saves a picture of each view. Nothing leaves your computer.
 *
 *   node check-page.mjs http://localhost:3000/pricing [--out folder] [--only phone|computer] [--json]
 *
 * It needs Playwright in the project: npm i -D playwright && npx playwright install chromium
 */
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const option = (name) => {
  const at = args.indexOf(`--${name}`);
  return at < 0 ? undefined : args[at + 1];
};
const address = args.find((arg) => /^https?:\/\//.test(arg));
if (!address) {
  console.error("Give the address of a running page, for example: node check-page.mjs http://localhost:3000");
  process.exit(2);
}

/* The script lives in a skill folder, so it looks for Playwright in the project you run it from. */
async function loadChromium() {
  const require = createRequire(pathToFileURL(path.join(process.cwd(), "package.json")));
  for (const name of ["playwright", "@playwright/test", "playwright-core"]) {
    try {
      const loaded = await import(pathToFileURL(require.resolve(name)).href);
      const chromium = loaded.chromium ?? loaded.default?.chromium;
      if (chromium) return chromium;
    } catch {
      /* Not installed under this name. */
    }
  }
  console.error("Playwright is missing. Run: npm i -D playwright && npx playwright install chromium");
  process.exit(2);
}

const VIEWS = [
  { name: "computer", width: 1440, height: 900 },
  { name: "phone", width: 390, height: 844 },
].filter((view) => !option("only") || view.name === option("only"));

/* Runs inside the page. */
function inspect() {
  const found = [];
  const seen = new Set();
  const describe = (element) => {
    const name = (element.getAttribute("aria-label") || element.textContent || element.getAttribute("src") || "").trim().replace(/\s+/g, " ");
    return `<${element.tagName.toLowerCase()}>${name ? ` "${name.slice(0, 48)}"` : ""}`;
  };
  const add = (kind, element, detail = "") => {
    const text = `${element ? describe(element) : ""}${detail ? `${element ? ", " : ""}${detail}` : ""}`;
    if (seen.has(kind + text)) return;
    seen.add(kind + text);
    found.push({ kind, text });
  };

  const canvas = Object.assign(document.createElement("canvas"), { width: 1, height: 1 });
  const paint = canvas.getContext("2d", { willReadFrequently: true });
  const rgba = (color) => {
    paint.clearRect(0, 0, 1, 1);
    paint.fillStyle = color;
    paint.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const light = (color) => {
    const [r, g, b] = color.map((part) => {
      const c = part / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  /* The color behind an element, or null when a picture or a gradient makes that unclear. */
  const behind = (element) => {
    const layers = [];
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage !== "none") return null;
      if (style.position === "absolute" || style.position === "fixed" || Number(style.opacity) < 1) return null;
      const color = rgba(style.backgroundColor);
      if (color[3] > 0) layers.push(color);
      if (color[3] === 1) break;
      if ([...node.children].some((child) => ["CANVAS", "IMG", "VIDEO"].includes(child.tagName))) return null;
    }
    return layers.reverse().reduce((under, top) => over(top, under), [255, 255, 255, 1]);
  };

  const visible = (element) => {
    const box = element.getBoundingClientRect();
    return box.width > 1 && box.height > 1 && element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  const hidden = (element) => element.closest('[aria-hidden="true"], [inert]');

  const width = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > width + 1) {
    add("Scrolls sideways", null, `${document.documentElement.scrollWidth - width} px wider than the screen`);
  }

  for (const element of document.body.querySelectorAll("*")) {
    if (!visible(element) || hidden(element) || element.closest("svg")) continue;
    const style = getComputedStyle(element);
    const own = [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim());

    if (own) {
      const size = parseFloat(style.fontSize);
      if (size < 11) add("Very small text", element, `${size} px`);
      if (element.scrollWidth > element.clientWidth + 2 && style.overflowX === "hidden" && style.textOverflow !== "ellipsis" && element.clientWidth) {
        add("Cut off text", element);
      }
      const back = behind(element);
      if (back && !element.closest(":disabled, [aria-disabled='true']") && style.backgroundClip !== "text") {
        const [high, low] = [light(over(rgba(style.color), back)), light(back)].sort((a, b) => b - a);
        const ratio = (high + 0.05) / (low + 0.05);
        const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
        if (ratio < (large ? 3 : 4.5)) add("Hard to read", element, `contrast ${ratio.toFixed(1)}, needs ${large ? 3 : 4.5}`);
      }
    }

    if (element.matches("a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=switch], [role=checkbox], [role=slider]")) {
      const label = element.getAttribute("aria-label") || element.getAttribute("title") || element.textContent.trim() ||
        [...(element.labels ?? [])].map((item) => item.textContent).join("").trim() ||
        (element.getAttribute("aria-labelledby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join("").trim() ||
        element.querySelector("img[alt]:not([alt='']), svg title")?.outerHTML || (element.matches("input[type=submit]") && element.value);
      if (!label) add("Control without a name", element, element.className && typeof element.className === "string" ? `class "${element.className.slice(0, 40)}"` : "");
      const box = element.getBoundingClientRect();
      const inText = style.display === "inline" && element.parentElement?.textContent.trim() !== element.textContent.trim();
      if (!inText && !element.labels?.length && (box.width < 24 || box.height < 24)) {
        add("Small to press", element, `${Math.round(box.width)} × ${Math.round(box.height)} px, needs 24`);
      }
    }
    if (element.tagName === "IMG") {
      if (element.complete && !element.naturalWidth) add("Broken picture", element);
      if (!element.hasAttribute("alt")) add("Picture without alt text", element);
    }
  }
  if (!document.querySelector("h1")) add("No main heading", null, "the page has no h1");
  return found;
}

/* Presses Tab a few times and looks for a change where the focus lands. */
async function lostFocus(page) {
  const lost = new Set();
  await page.evaluate(() => window.scrollTo(0, 0));
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    const name = await page.evaluate(() => {
      const element = document.activeElement;
      if (!element || element === document.body || element.closest("nextjs-portal")) return null;
      const look = () => {
        const parts = [];
        for (let node = element, up = 0; node && up < 3; node = node.parentElement, up++) {
          const s = getComputedStyle(node);
          parts.push(s.outlineStyle === "none" ? "" : s.outline, s.boxShadow, s.borderColor, s.backgroundColor, s.textDecoration);
        }
        return parts.join("|");
      };
      element.style.transition = "none";
      const focused = look();
      element.blur();
      const plain = look();
      element.focus({ focusVisible: true, preventScroll: true });
      element.style.transition = "";
      return focused === plain ? `<${element.tagName.toLowerCase()}> "${(element.getAttribute("aria-label") || element.textContent || "").trim().slice(0, 48)}"` : null;
    });
    if (name) lost.add(name);
  }
  return [...lost].map((text) => ({ kind: "Focus you cannot see", text }));
}

const chromium = await loadChromium();
const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
const out = path.resolve(option("out") ?? path.join(os.tmpdir(), "readyish-check"));
await mkdir(out, { recursive: true });

async function check(view, mode) {
  const context = await browser.newContext({
    viewport: { width: view.width, height: view.height },
    colorScheme: mode,
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push({ kind: "Error in the page", text: String(error.message).split("\n")[0].slice(0, 200) }));
  page.on("console", (message) => message.type() === "error" && errors.push({ kind: "Error in the console", text: message.text().split("\n")[0].slice(0, 200) }));
  page.on("response", (response) => response.status() >= 400 && errors.push({ kind: "Failed request", text: `${response.status()} ${response.url()}` }));

  try {
    await page.goto(address, { waitUntil: "load", timeout: 45_000 });
    await page.waitForLoadState("networkidle", { timeout: 4_000 }).catch(() => {});
    /* Readyish uses the class dark on the html element. */
    await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), mode === "dark");
    /* Walks down the page once, so parts that wait for the scroll are there. */
    await page.evaluate(async () => {
      for (let y = 0; y < Math.min(document.body.scrollHeight, 20_000); y += innerHeight * 0.8) {
        scrollTo({ top: y, behavior: "instant" });
        await new Promise((done) => setTimeout(done, 60));
      }
      scrollTo({ top: 0, behavior: "instant" });
      await new Promise((done) => setTimeout(done, 250));
    });
    const picture = path.join(out, `${view.name}-${mode}.png`);
    await page.screenshot({ path: picture, fullPage: true });
    const problems = [...errors, ...(await page.evaluate(inspect)), ...(view.name === "computer" ? await lostFocus(page) : [])];
    return { view: view.name, width: view.width, mode, picture, problems };
  } finally {
    await context.close();
  }
}

try {
  /* One at a time in each color mode, so a dev server is not flooded. */
  const results = (
    await Promise.all(
      ["light", "dark"].map(async (mode) => {
        const list = [];
        for (const view of VIEWS) list.push(await check(view, mode));
        return list;
      })
    )
  ).flat();

  const total = results.reduce((sum, result) => sum + result.problems.length, 0);
  if (args.includes("--json")) {
    console.log(JSON.stringify({ address, total, results }, null, 2));
  } else {
    console.log(`Checked ${address}\n`);
    for (const { view, width, mode, picture, problems } of results) {
      console.log(`${problems.length ? "✗" : "✓"} ${view}, ${width} px, ${mode}: ${problems.length || "no"} ${problems.length === 1 ? "problem" : "problems"}`);
      const kinds = Map.groupBy ? Map.groupBy(problems, (item) => item.kind) : problems.reduce((map, item) => map.set(item.kind, [...(map.get(item.kind) ?? []), item]), new Map());
      for (const [kind, items] of kinds) {
        console.log(`    ${kind} (${items.length})`);
        for (const item of items.slice(0, 6)) console.log(`      ${item.text}`);
        if (items.length > 6) console.log(`      and ${items.length - 6} more`);
      }
      console.log(`    ${picture}`);
    }
    console.log(total ? `\n${total} to look at. Fix them and run it again.` : "\nNothing found. Now look at the pictures yourself.");
  }
  process.exitCode = total ? 1 : 0;
} catch (error) {
  console.error(`Could not check ${address}: ${error.message.split("\n")[0]}`);
  process.exitCode = 2;
} finally {
  await browser.close();
}
