// Headless UI test for the Obscura frontend. The full open/prove/liquidate
// flow needs the Freighter extension + testnet, which is validated separately
// by browser_submit_check.mjs. Here we verify everything that renders without a
// wallet: chart, controls, wallet wiring, docs, and responsiveness.
import { chromium } from "playwright";
import assert from "node:assert/strict";

const BASE = process.env.BASE || "http://localhost:4173";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1600 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

console.log("loading", BASE);
await page.goto(BASE, { waitUntil: "load" });
await page.waitForFunction(() => !!window.snarkjs, null, { timeout: 20000 });
console.log("  snarkjs loaded");

// Self-drawn candle chart renders to a canvas.
await page.waitForSelector(".tvchart canvas", { timeout: 10000 });
const canvases = await page.$$(".tvchart canvas");
assert.ok(canvases.length > 0, "chart canvas should render");
console.log("  chart canvas rendered:", canvases.length);

// Custom stepper changes the number input without a wallet.
const sizeInput = 'input[type="number"]';
const before = await page.$eval(sizeInput, (el) => el.value);
await page.getByRole("button", { name: "increase SIZE (contracts)" }).click();
const after = await page.$eval(sizeInput, (el) => el.value);
assert.notEqual(before, after, "stepper + button should change size");
console.log("  stepper ok", before, "->", after);

// Wallet path is wired: with no Freighter, connect surfaces a clear message.
await page.getByRole("button", { name: "CONNECT WALLET" }).click();
await page.waitForFunction(
  () => /freighter/i.test(document.querySelector(".loglist")?.innerText || ""),
  null,
  { timeout: 10000 },
);
console.log("  wallet connect wired (freighter prompt path)");

await page.screenshot({ path: "e2e-screenshot.png", fullPage: true });
console.log("  screenshot -> frontend/e2e-screenshot.png");

// Docs page via navbar.
await page.getByRole("navigation").getByRole("link", { name: "Docs" }).click();
await page.waitForURL(/\/docs$/, { timeout: 10000 });
await page.getByRole("heading", { name: /USER GUIDE/ }).waitFor({ timeout: 10000 });
await page.getByRole("link", { name: "How it works" }).first().waitFor({ timeout: 10000 });
await page.screenshot({ path: "e2e-docs.png", fullPage: true });
console.log("  docs page ok -> frontend/e2e-docs.png");

// Responsive check at phone width (back on trade page).
await page.getByRole("navigation").getByRole("link", { name: "Trade" }).click();
await page.waitForURL((u) => new URL(u).pathname === "/", { timeout: 10000 });
await page.setViewportSize({ width: 390, height: 1500 });
await page.waitForTimeout(200);
await page.screenshot({ path: "e2e-mobile.png", fullPage: true });
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
assert.ok(overflow <= 2, `horizontal overflow at 390px: ${overflow}px`);
console.log("  mobile ok (no horizontal overflow) -> frontend/e2e-mobile.png");

const realErrors = errors.filter((e) => !/favicon|font|net::ERR_/i.test(e));
assert.equal(realErrors.length, 0, `console errors: ${realErrors.join(" | ")}`);

await browser.close();
console.log("E2E PASSED");
process.exit(0);
