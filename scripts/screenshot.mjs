// Captures screenshots of the running app (used for the README and visual checks).
// Usage: node scripts/screenshot.mjs <outDir> [baseUrl]
import { chromium } from "playwright";

const out = process.argv[2] ?? "docs";
const base = process.argv[3] ?? "http://localhost:3000";
const pool = process.argv[4] ?? "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE";
const tag = process.argv[5] ?? "planner";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto(base, { waitUntil: "networkidle" });
await page.waitForSelector("table tbody tr td a");
await page.screenshot({ path: `${out}/home.png`, fullPage: true });

await page.goto(`${base}/pool/${pool}`, { waitUntil: "networkidle" });
await page.waitForSelector("text=Every 7-day window", { timeout: 60000 });
await page.waitForTimeout(4000); // let pool comparison finish
await page.screenshot({ path: `${out}/${tag}-full.png`, fullPage: true });
await page.screenshot({ path: `${out}/${tag}.png` });

console.log(errors.length ? "console errors:\n" + errors.join("\n") : "no console errors");
await browser.close();
