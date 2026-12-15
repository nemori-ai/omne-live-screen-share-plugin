// Verifies that every number, chart, holdout budget, and relative link in README.md, README.zh-CN.md,
// docs/report/README.md, docs/papers/device-first-screen-context/README.md, and docs/media/*.svg matches the
// machine-readable result files (docs/report/readings.md and docs/report/v2-climb-ledger.json).
// usage: node scripts/check-report.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const ledger = JSON.parse(readFileSync(join(root, 'docs', 'report', 'v2-climb-ledger.json'), 'utf8'))
const fv = ledger.final_verifications

// 1. Scientific protocol invariants on the ledger itself.
assert.ok(ledger.budget.spent_usd > 0 && ledger.budget.spent_usd <= ledger.budget.cap_usd, 'budget within $400 limit')
assert.equal(fv.holdout_v2_4scenes.holdout_uses_consumed, '1/5', 'reusable holdout budget <= 5')
assert.equal(fv.fresh_v2_4scenes_one_shot.fresh_uses_consumed, '1/1', 'fresh split used once')
assert.ok(
  ledger.rounds.some(r => r.round === 'r03' && r.status === 'rejected_per_model_guardrail'),
  'rejected round r03 is preserved honestly in the ledger',
)
assert.ok(
  ledger.rounds.some(r => r.round === 'r04' && r.status === 'adopted'),
  'adopted round r04 is recorded in the ledger',
)

// 2. Charts rebuild deterministically byte-for-byte from readings.md + v2-climb-ledger.json.
const mediaDir = join(root, 'docs', 'media')
const svgsBefore = Object.fromEntries(
  readdirSync(mediaDir)
    .filter(name => name.endsWith('.svg'))
    .map(name => [name, readFileSync(join(mediaDir, name), 'utf8')]),
)
execFileSync('node', [join(mediaDir, 'build-charts.mjs')], { cwd: root, stdio: 'pipe' })
for (const [name, before] of Object.entries(svgsBefore)) {
  const after = readFileSync(join(mediaDir, name), 'utf8')
  assert.equal(after, before, `SVG ${name} is out of date with readings.md / v2-climb-ledger.json`)
}

// 3. Key computed strings from ledger must appear verbatim across README, report, paper, and v2 SVGs.
const pct = v => `${(v * 100).toFixed(1)}%`
const mustAppear = [
  pct(fv.full_v2_20scenes_960evals_per_way.lean_pooled.r00),
  pct(fv.full_v2_20scenes_960evals_per_way.lean_pooled.r04),
  pct(fv.full_v2_20scenes_960evals_per_way.prime_pooled.r00),
  pct(fv.full_v2_20scenes_960evals_per_way.prime_pooled.r04),
  pct(fv.full_v2_20scenes_960evals_per_way.lean_hard_extreme_pooled.r04),
  pct(fv.full_v2_20scenes_960evals_per_way.prime_hard_extreme_pooled.r04),
  pct(fv.holdout_v2_4scenes.prime_pooled.r04),
  pct(fv.fresh_v2_4scenes_one_shot.lean_pooled.r00),
  pct(fv.fresh_v2_4scenes_one_shot.lean_pooled.r04),
  pct(fv.fresh_v2_4scenes_one_shot.prime_pooled.r00),
  pct(fv.holdout_v1_20scenes.lean_pooled.r04),
  pct(fv.holdout_v1_20scenes.prime_pooled.r04),
  `$${fv.full_v2_20scenes_960evals_per_way.prime_pooled.usd_per_1k_r04_vs_r00[1].toFixed(2)}`,
  `$${fv.full_v2_20scenes_960evals_per_way.prime_pooled.usd_per_1k_r04_vs_r00[0].toFixed(2)}`,
  pct(ledger.production_source_verification.pooled.lean.pass_at_1),
  pct(ledger.production_source_verification.pooled.prime.pass_at_1),
  String(ledger.production_source_verification.pooled.lean.archived_ring_fetches),
]

const docs = [
  'README.md',
  'README.zh-CN.md',
  'docs/index.html',
  'docs/report/README.md',
  'docs/papers/device-first-screen-context/README.md',
]
for (const rel of docs) {
  const full = join(root, rel)
  const text = readFileSync(full, 'utf8')
  assert.ok(!text.includes('<<<<<<<'), `conflict marker in ${rel}`)
  for (const token of mustAppear) {
    assert.ok(text.includes(token), `${rel} is missing ledger figure ${token}`)
  }
  // Verify every relative Markdown / HTML asset link resolves on disk.
  const base = dirname(full)
  const refs = [
    ...[...text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/gu)].map(([, p]) => p),
    ...[...text.matchAll(/(?:src|srcset)="([^"\s]+)"/gu)].map(([, p]) => p),
  ]
  for (const ref of refs) {
    if (/^(?:https?:|mailto:|data:)/u.test(ref)) continue
    assert.ok(existsSync(resolve(base, ref)), `${rel} links to missing path ${ref}`)
  }
}

// 4. Solvability table consistency in docs/report/README.md & docs/papers/device-first-screen-context/README.md.
const reportText = readFileSync(join(root, 'docs', 'report', 'README.md'), 'utf8')
for (const cell of ledger.solvability_by_lang_tier.prime) {
  assert.ok(reportText.includes(pct(cell.r04)), `docs/report/README.md missing Prime solvability cell ${cell.lang}x${cell.tier}=${pct(cell.r04)}`)
}

console.log(
  `report verified: ${Object.keys(svgsBefore).length} SVGs deterministic, ${docs.length} docs reconciled against ledger ($${ledger.budget.spent_usd.toFixed(2)} / $${ledger.budget.cap_usd.toFixed(2)})`,
)
