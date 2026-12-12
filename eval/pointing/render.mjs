// Renders each page three ways: plain, with a lettered grid, with numbered marks on every candidate; writes
// the box of every candidate to truth.json. usage: node render.mjs (from eval/pointing)
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { PAGES } from './pages.mjs'
// Playwright is the one the renderer of the benchmark installs: run `npm install` in eval/render first.
const require = createRequire(new URL('../render/', import.meta.url))
const { chromium } = require('playwright')
const [W, H, COLS, ROWS] = [1280, 800, 16, 10]
mkdirSync('shots', { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: W, height: H } })
const out = []
for (const { name, html, targets } of PAGES) {
  await page.setContent(html)
  const boxes = await page.evaluate(() => [...document.querySelectorAll('[data-t]')].map(el => { const r = el.getBoundingClientRect(); return { id: el.dataset.t, x: r.x, y: r.y, w: r.width, h: r.height } }))
  await page.screenshot({ path: `shots/${name}-plain.jpg`, quality: 80, type: 'jpeg' })
  await page.evaluate(([W, H, COLS, ROWS]) => {
    const g = document.createElement('div'); g.id = 'g'; g.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:99`
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const d = document.createElement('div')
      d.style.cssText = `position:absolute;left:${c * W / COLS}px;top:${r * H / ROWS}px;width:${W / COLS}px;height:${H / ROWS}px;border:1px solid rgba(220,0,120,.45);font:10px monospace;color:rgba(200,0,100,.95);padding:1px 2px`
      d.textContent = String.fromCharCode(65 + c) + String(r + 1); g.appendChild(d)
    }
    document.body.appendChild(g)
  }, [W, H, COLS, ROWS])
  await page.screenshot({ path: `shots/${name}-grid.jpg`, quality: 80, type: 'jpeg' })
  await page.evaluate(boxes => {
    document.getElementById('g').remove()
    boxes.forEach((b, i) => { const d = document.createElement('div')
      d.style.cssText = `position:fixed;left:${Math.max(0, b.x - 9)}px;top:${Math.max(0, b.y - 9)}px;z-index:99;background:#d6007a;color:#fff;font:bold 11px monospace;padding:0 3px;border-radius:7px;line-height:15px`
      d.textContent = String(i + 1); document.body.appendChild(d) })
  }, boxes)
  await page.screenshot({ path: `shots/${name}-marks.jpg`, quality: 80, type: 'jpeg' })
  out.push({ name, boxes, targets })
}
await browser.close()
writeFileSync('truth.json', JSON.stringify({ W, H, COLS, ROWS, pages: out }, null, 1))
console.log(out.map(p => `${p.name}: ${p.boxes.length} candidates, ${Object.keys(p.targets).length} targets`).join('\n'))
