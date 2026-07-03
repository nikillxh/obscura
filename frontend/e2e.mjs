// Headless end-to-end test of the Obscura UI: loads the built app, runs the
// real in-browser Groth16 prover, and drives the open -> prove -> liquidate
// flow, asserting on-chain status transitions. Also captures a screenshot.
import { chromium } from "playwright";
import assert from "node:assert/strict";

const BASE = process.env.BASE || "http://localhost:4173";

// React tracks controlled inputs via a value setter; set it natively then
// dispatch input/change so onChange fires.
async function setRange(page, selector, value) {
  await page.$eval(
    selector,
    (el, v) => {
      const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
      set.call(el, String(v));
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    },
    value,
  );
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1600 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

const status = () => page.getByTestId("status").innerText();
const commitment = () => page.getByTestId("commitment").innerText();

console.log("loading", BASE);
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForFunction(() => !!window.snarkjs, null, { timeout: 20000 });
console.log("  snarkjs loaded");

await page.getByRole("button", { name: "CONNECT WALLET" }).click();
await page.getByRole("button", { name: /OPEN POSITION/ }).click();
await page.waitForFunction(
  () => document.querySelector('[data-testid="commitment"]').innerText.trim() !== "-",
  null,
  { timeout: 30000 },
);
const c = await commitment();
assert.notEqual(c.trim(), "-", "commitment should be set after open");
console.log("  opened, commitment =", c);

// Solvent case at default mark (3142).
await page.getByRole("button", { name: /PROVE SOLVENCY/ }).click();
await page.waitForFunction(
  () => ["SOLVENT", "LIQUIDATABLE"].includes(document.querySelector('[data-testid="status"]').innerText.trim()),
  null,
  { timeout: 30000 },
);
assert.equal((await status()).trim(), "SOLVENT", "should be solvent at mark 3142");
await page.screenshot({ path: "e2e-solvent.png", fullPage: true });
console.log("  proof #1: SOLVENT");

// Crash the price -> liquidatable.
await setRange(page, 'input[type="range"]', 2400);
await page.getByRole("button", { name: /PROVE SOLVENCY/ }).click();
await page.waitForFunction(
  () => document.querySelector('[data-testid="status"]').innerText.trim() === "LIQUIDATABLE",
  null,
  { timeout: 30000 },
);
assert.equal((await status()).trim(), "LIQUIDATABLE", "should be liquidatable at mark 2400");
console.log("  proof #2: LIQUIDATABLE");

// Liquidate.
await page.getByRole("button", { name: /PROVE UNDERWATER & LIQUIDATE/ }).click();
await page.waitForFunction(
  () => document.querySelector('[data-testid="status"]').innerText.trim() === "LIQUIDATED",
  null,
  { timeout: 15000 },
);
assert.equal((await status()).trim(), "LIQUIDATED", "should be liquidated");
console.log("  liquidated");

await page.screenshot({ path: "e2e-screenshot.png", fullPage: true });
console.log("  screenshot -> frontend/e2e-screenshot.png");

// Responsive check at phone width.
await page.setViewportSize({ width: 390, height: 1400 });
await page.waitForTimeout(150);
await page.screenshot({ path: "e2e-mobile.png", fullPage: true });
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
assert.ok(overflow <= 2, `horizontal overflow at 390px: ${overflow}px`);
console.log("  mobile ok (no horizontal overflow) -> frontend/e2e-mobile.png");

const realErrors = errors.filter((e) => !/favicon|font|net::ERR_/.test(e));
assert.equal(realErrors.length, 0, `console errors: ${realErrors.join(" | ")}`);

await browser.close();
console.log("E2E PASSED");
process.exit(0);
