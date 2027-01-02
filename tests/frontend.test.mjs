import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  NFL_PLAYS,
  getPlay,
  resolvePlayState,
  sampleRoute,
} from '../src/playbooks.ts'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')

const ALL_18_ROLES = [
  'QB', 'RB', 'FB', 'WR', 'TE', 'OT', 'G', 'C',
  'EDGE', 'DT', 'LB', 'CB', 'S', 'K', 'P', 'LS', 'KR', 'PR',
]

// ============================================================================
// 1. NFL Playbooks & 2D/3D Route Resolution (24 plays × 18 roles × 4 branches)
// ============================================================================
test('NFL_PLAYS contains 24 authentic bilingual plays with 12 offense, 8 defense, 4 special teams', () => {
  assert.equal(NFL_PLAYS.length, 24)
  const counts = { offense: 0, defense: 0, special: 0 }
  const seenIds = new Set()

  for (const play of NFL_PLAYS) {
    assert.ok(!seenIds.has(play.id), `duplicate play id: ${play.id}`)
    seenIds.add(play.id)
    assert.ok(play.nameEn.length > 0 && play.nameZh.length > 0, `missing bilingual name: ${play.id}`)
    assert.ok(play.formationEn.length > 0 && play.formationZh.length > 0, `missing formation: ${play.id}`)
    assert.ok(play.summaryEn.length > 0 && play.summaryZh.length > 0, `missing summary: ${play.id}`)
    assert.ok(play.losX >= 0 && play.losX <= 160, `invalid losX on ${play.id}: ${play.losX}`)
    counts[play.side]++
  }

  assert.deepEqual(counts, { offense: 12, defense: 8, special: 4 })
})

test('Every play has 11 offense, 11 defense, 4 branches, and strictly in-bounds field coordinates', () => {
  for (const play of NFL_PLAYS) {
    assert.equal(play.offense.length, 11, `${play.id} offense count`)
    assert.equal(play.defense.length, 11, `${play.id} defense count`)
    assert.equal(play.branches.length, 4, `${play.id} branches count`)

    for (const group of [play.offense, play.defense]) {
      for (const player of group) {
        assert.ok(player.role.length > 0 && player.tag.length > 0, `${play.id} missing role/tag`)
        assert.ok(player.x >= 0 && player.x <= 160, `${play.id} ${player.tag} x OOB: ${player.x}`)
        assert.ok(player.y >= 0 && player.y <= 100, `${play.id} ${player.tag} y OOB: ${player.y}`)
        assert.ok(player.route.length >= 2, `${play.id} ${player.tag} route too short`)
        assert.equal(player.route[0][0], player.x, `${play.id} ${player.tag} route start x mismatch`)
        assert.equal(player.route[0][1], player.y, `${play.id} ${player.tag} route start y mismatch`)
        for (const [rx, ry] of player.route) {
          assert.ok(rx >= 0 && rx <= 160, `${play.id} ${player.tag} route x OOB: ${rx}`)
          assert.ok(ry >= 0 && ry <= 100, `${play.id} ${player.tag} route y OOB: ${ry}`)
        }
      }
    }

    for (const [bi, branch] of play.branches.entries()) {
      assert.ok(branch.labelEn.length > 0 && branch.labelZh.length > 0, `${play.id} branch ${bi} missing labels`)
      assert.ok(branch.route.length >= 2, `${play.id} branch ${bi} route too short`)
      for (const [rx, ry] of branch.route) {
        assert.ok(rx >= 0 && rx <= 160, `${play.id} branch ${bi} route x OOB: ${rx}`)
        assert.ok(ry >= 0 && ry <= 100, `${play.id} branch ${bi} route y OOB: ${ry}`)
      }
      const [bx, by] = branch.ballTarget
      assert.ok(bx >= 0 && bx <= 160 && by >= 0 && by <= 100, `${play.id} branch ${bi} ballTarget OOB`)
    }
  }
})

test('getPlay wraps safely and sampleRoute matches exact endpoints and arc-length midpoint', () => {
  assert.equal(getPlay(0).id, NFL_PLAYS[0].id)
  assert.equal(getPlay(24).id, NFL_PLAYS[0].id)
  assert.equal(getPlay(-1).id, NFL_PLAYS[23].id)
  assert.equal(getPlay(25.9).id, NFL_PLAYS[1].id)

  // L-shaped route: 20 units right + 20 units down -> total length 40, midpoint at (70, 50)
  const route = [[50, 50], [70, 50], [70, 70]]
  assert.deepEqual(sampleRoute(route, 0), [50, 50])
  assert.deepEqual(sampleRoute(route, 1), [70, 70])
  const mid = sampleRoute(route, 0.5)
  assert.ok(Math.abs(mid[0] - 70) < 1e-6 && Math.abs(mid[1] - 50) < 1e-6)

  // Quarter point is halfway along the first segment: (60, 50)
  const q1 = sampleRoute(route, 0.25)
  assert.ok(Math.abs(q1[0] - 60) < 1e-6 && Math.abs(q1[1] - 50) < 1e-6)

  // Degenerate / boundary inputs
  assert.deepEqual(sampleRoute([], 0.5), [80, 50])
  assert.deepEqual(sampleRoute([[40, 30]], 0.5), [40, 30])
  assert.deepEqual(sampleRoute([[40, 30], [40, 30]], 0.5), [40, 30])
  assert.deepEqual(sampleRoute(route, -0.5), [50, 50])
  assert.deepEqual(sampleRoute(route, 1.5), [70, 70])
})

test('resolvePlayState cleanly resolves all 24 plays × 18 roles × 4 branches without mutating source plays', () => {
  const snapshotBefore = JSON.stringify(NFL_PLAYS)

  for (const play of NFL_PLAYS) {
    for (const role of ALL_18_ROLES) {
      const signatures = new Set()
      for (let b = 0; b < 4; b++) {
        const state = resolvePlayState(play, role, b)
        assert.equal(state.offense.length, 11)
        assert.equal(state.defense.length, 11)
        assert.ok(state.highlightSide === 'offense' || state.highlightSide === 'defense')
        assert.ok(state.highlightIndex >= 0 && state.highlightIndex < 11)
        assert.equal(state.branchIndex, b)

        const [sx, sy] = state.ballStart
        const [tx, ty] = state.ballTarget
        assert.ok(Number.isFinite(sx) && sx >= 0 && sx <= 160)
        assert.ok(Number.isFinite(sy) && sy >= 0 && sy <= 100)
        assert.ok(Number.isFinite(tx) && tx >= 0 && tx <= 160)
        assert.ok(Number.isFinite(ty) && ty >= 0 && ty <= 100)

        const highlighted = (state.highlightSide === 'defense' ? state.defense : state.offense)[state.highlightIndex]
        const sampled = sampleRoute(highlighted.route, 0.65)
        assert.ok(Number.isFinite(sampled[0]) && Number.isFinite(sampled[1]))
        signatures.add(`${JSON.stringify(highlighted.route)}|${tx},${ty}`)
      }
      // At least 3 distinct visual configurations across the 4 branches
      assert.ok(signatures.size >= 3, `${play.id} (${role}) had too few distinct branch states`)
    }
  }

  assert.equal(JSON.stringify(NFL_PLAYS), snapshotBefore, 'resolvePlayState mutated NFL_PLAYS')
})

// ============================================================================
// 2. Unit Conversions (US <-> Metric Roundtrip & Formatting)
// ============================================================================
function fmtHeight(inches, metric = false) {
  if (inches == null || inches <= 0 || !Number.isFinite(inches)) return ''
  if (metric) return `${Math.round(inches * 2.54)} cm`
  const total = Math.round(inches)
  return `${Math.floor(total / 12)}'${total % 12}"`
}

function fmtWeight(lbs, metric = false) {
  if (lbs == null || lbs <= 0 || !Number.isFinite(lbs)) return ''
  if (metric) return `${Math.round(lbs * 0.45359237)} kg`
  return `${Math.round(lbs)} lb`
}

function fmtMoney(millions) {
  if (millions == null || !Number.isFinite(millions)) return '—'
  const sign = millions < 0 ? '−' : ''
  const abs = Math.abs(millions)
  if (abs > 0 && abs < 1) return `${sign}$${Math.round(abs * 1000)}K`
  return `${sign}$${abs.toFixed(1)}M`
}

test('US <-> Metric height & weight conversions roundtrip accurately and handle invalid values', () => {
  assert.equal(fmtHeight(74, false), `6'2"`)
  assert.equal(fmtHeight(74, true), '188 cm')
  assert.equal(fmtWeight(225, false), '225 lb')
  assert.equal(fmtWeight(225, true), '102 kg')

  for (let inches = 66; inches <= 81; inches++) {
    const cm = Math.round(inches * 2.54)
    const backInches = cm / 2.54
    assert.ok(Math.abs(backInches - inches) <= 0.25, `height roundtrip drift at ${inches} in`)
  }
  for (let lbs = 165; lbs <= 365; lbs += 5) {
    const kg = Math.round(lbs * 0.45359237)
    const backLbs = kg / 0.45359237
    assert.ok(Math.abs(backLbs - lbs) <= 1.2, `weight roundtrip drift at ${lbs} lb`)
  }

  assert.equal(fmtHeight(null), '')
  assert.equal(fmtHeight(0), '')
  assert.equal(fmtHeight(Number.NaN, true), '')
  assert.equal(fmtWeight(-10), '')
  assert.equal(fmtMoney(45), '$45.0M')
  assert.equal(fmtMoney(0.85), '$850K')
  assert.equal(fmtMoney(-1.25), '−$1.3M')
  assert.equal(fmtMoney(null), '—')
})

// ============================================================================
// 3. 8-Drill Combine RAS Percentile Bounds & Missing-Drill Omission
// ============================================================================
const COMBINE_DRILLS = ['ht', 'wt', 'forty', 'bench', 'vertical', 'broad_jump', 'cone', 'shuttle']
const HIGHER_BETTER = new Set(['ht', 'wt', 'bench', 'vertical', 'broad_jump'])

function computeRas8(player, cohort) {
  const scores = []
  for (const drill of COMBINE_DRILLS) {
    const val = player[drill]
    if (val == null || !Number.isFinite(val)) continue
    const peers = cohort.map(r => r[drill]).filter(v => v != null && Number.isFinite(v))
    if (!peers.length) continue
    const higher = HIGHER_BETTER.has(drill)
    let below = 0
    let equal = 0
    for (const p of peers) {
      if (p === val) equal++
      else if (higher ? p < val : p > val) below++
    }
    const pct = ((below + 0.5 * equal) / peers.length) * 100
    scores.push(Math.max(0, Math.min(100, pct)))
  }
  if (!scores.length) return { ras: null, drills: 0 }
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length
  return { ras: Math.round(mean * 10) / 10, drills: scores.length }
}

test('8-drill RAS enforces [0, 100] bounds, correct lower-is-better polarity, and omits missing drills cleanly', () => {
  const catalogSrc = readFileSync(resolve(ROOT, 'catalog.py'), 'utf8')
  for (const drill of COMBINE_DRILLS) {
    assert.ok(catalogSrc.includes(`"${drill}"`), `catalog.py missing combine drill ${drill}`)
  }

  const cohort = [
    { ht: 70, wt: 190, forty: 4.65, bench: 10, vertical: 31, broad_jump: 112, cone: 7.25, shuttle: 4.40 },
    { ht: 72, wt: 205, forty: 4.52, bench: 14, vertical: 35, broad_jump: 120, cone: 7.02, shuttle: 4.24 },
    { ht: 74, wt: 215, forty: 4.44, bench: 18, vertical: 38, broad_jump: 126, cone: 6.88, shuttle: 4.12 },
    { ht: 76, wt: 225, forty: 4.35, bench: 22, vertical: 41, broad_jump: 132, cone: 6.72, shuttle: 4.01 },
  ]

  const eliteAll8 = computeRas8(
    { ht: 77, wt: 230, forty: 4.28, bench: 25, vertical: 43, broad_jump: 135, cone: 6.60, shuttle: 3.95 },
    cohort,
  )
  assert.equal(eliteAll8.drills, 8)
  assert.equal(eliteAll8.ras, 100)

  const slowAll8 = computeRas8(
    { ht: 68, wt: 175, forty: 4.90, bench: 6, vertical: 28, broad_jump: 105, cone: 7.60, shuttle: 4.70 },
    cohort,
  )
  assert.equal(slowAll8.drills, 8)
  assert.equal(slowAll8.ras, 0)

  // Missing 4 drills must be omitted (not treated as zero!)
  const partialElite = computeRas8(
    { ht: 77, wt: null, forty: 4.28, bench: null, vertical: 43, broad_jump: null, cone: 6.60, shuttle: undefined },
    cohort,
  )
  assert.equal(partialElite.drills, 4)
  assert.equal(partialElite.ras, 100)

  // Faster 40-yard time must score strictly higher than slower time
  const fastForty = computeRas8({ forty: 4.30 }, cohort)
  const slowForty = computeRas8({ forty: 4.70 }, cohort)
  assert.ok(fastForty.ras > slowForty.ras)

  // Zero recorded drills yields null
  assert.deepEqual(computeRas8({}, cohort), { ras: null, drills: 0 })
})

// ============================================================================
// 4. IDW Prospect Grid Interpolation Monotonicity & Edge Cases
// ============================================================================
function idwInterpolatePath(grid, query, scale, k = 4) {
  if (!grid.length) return null
  const safeScale = Math.max(1, scale)
  const scored = grid.map(entry => {
    const dist = Math.hypot(
      (entry.age - query.age) / 4,
      (entry.games - query.games) / 17,
      (entry.volume - query.volume) / safeScale,
    )
    return { entry, dist }
  }).sort((a, b) => a.dist - b.dist)

  if (scored[0].dist < 1e-9) return scored[0].entry.path

  const neighbors = scored.slice(0, Math.min(k, scored.length))
  const weights = neighbors.map(n => 1 / Math.pow(Math.max(n.dist, 1e-6), 2))
  const wSum = weights.reduce((a, b) => a + b, 0)

  const horizons = neighbors[0].entry.path.length
  const out = []
  for (let h = 0; h < horizons; h++) {
    const stepLen = neighbors[0].entry.path[h].length
    const row = []
    for (let col = 0; col < stepLen; col++) {
      let acc = 0
      let colW = 0
      for (let i = 0; i < neighbors.length; i++) {
        const val = neighbors[i].entry.path[h][col]
        if (val != null && Number.isFinite(val)) {
          acc += val * weights[i]
          colW += weights[i]
        }
      }
      row.push(colW > 0 ? acc / colW : null)
    }
    // Clamp roster probability cleanly to [0, 1]
    if (row[0] != null) row[0] = Math.max(0, Math.min(1, row[0]))
    out.push(row)
  }
  assert.ok(wSum > 0)
  return out
}

test('IDW prospect interpolation handles exact hits, preserves monotonicity and P10<=P50<=P90, and guards edge cases', () => {
  const makePath = (baseVol, rosterBase) =>
    Array.from({ length: 10 }, (_, idx) => {
      const decay = Math.max(0.1, 1 - idx * 0.08)
      const r = Math.max(0.05, Math.min(0.99, rosterBase * decay))
      const med = baseVol * decay
      return [r, 8 * decay, 13 * decay, 16.5 * decay, med * 0.65, med, med * 1.35]
    })

  const grid = [
    { age: 22, games: 10, volume: 1500, path: makePath(1500, 0.72) },
    { age: 22, games: 14, volume: 2500, path: makePath(2500, 0.84) },
    { age: 22, games: 16, volume: 3500, path: makePath(3500, 0.92) },
    { age: 22, games: 17, volume: 4500, path: makePath(4500, 0.97) },
  ]

  // Exact match returns identical path without NaN
  const exact = idwInterpolatePath(grid, { age: 22, games: 14, volume: 2500 }, 4000)
  assert.deepEqual(exact, grid[1].path)

  // Monotonicity across increasing volume
  const sampleVols = [1600, 2100, 2800, 3400, 4200]
  let prevY1Med = -Infinity
  for (const vol of sampleVols) {
    const path = idwInterpolatePath(grid, { age: 22, games: 14, volume: vol }, 4000)
    assert.equal(path.length, 10)
    for (const step of path) {
      assert.ok(step[0] >= 0 && step[0] <= 1, 'roster probability out of [0,1]')
      assert.ok(step[1] <= step[2] && step[2] <= step[3], 'weeks P10<=P50<=P90 violated')
      assert.ok(step[4] <= step[5] && step[5] <= step[6], 'production P10<=P50<=P90 violated')
    }
    assert.ok(path[0][5] >= prevY1Med, `non-monotonic median at volume=${vol}: ${path[0][5]} < ${prevY1Med}`)
    prevY1Med = path[0][5]
  }

  // Edge cases: empty grid & single-point grid
  assert.equal(idwInterpolatePath([], { age: 22, games: 12, volume: 2000 }, 4000), null)
  const single = idwInterpolatePath([grid[0]], { age: 25, games: 8, volume: 3000 }, 4000)
  assert.equal(single.length, 10)
  assert.ok(Math.abs(single[0][5] - grid[0].path[0][5]) < 1e-6)
})

// ============================================================================
// 5. 8-Dimension DNA Rank-Decay Weights & Cosine Similarity Bounds [0, 100]
// ============================================================================
const RANK_DECAY = [1.0, 0.45, -0.25, -0.85]
const CHOICE_DNA_WEIGHTS = [
  [0.35, 0.85, -0.15, 0.45, 0.25, 0.65, -0.10, 0.90],
  [0.55, 0.60, -0.35, 0.95, -0.10, 1.00, 0.10, 0.25],
  [0.80, 0.15, 1.00, 0.10, 0.95, -0.45, 0.90, 0.15],
  [0.25, 0.90, 0.45, 0.50, 0.80, 0.55, 0.55, 0.85],
]

function cosineSimilarityPct(a, b) {
  let dot = 0
  let magA = 0
  let magB = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    magA += a[i] * a[i]
    magB += b[i] * b[i]
  }
  if (magA <= 0 || magB <= 0) return 0
  const cos = Math.max(0, Math.min(1, dot / (Math.sqrt(magA) * Math.sqrt(magB))))
  return Math.round(cos * 1000) / 10
}

test('8-dimension DNA_DIMS, rank-decay weights, and cosine similarity obey strict bounds', () => {
  const dataSrc = readFileSync(resolve(ROOT, 'src/data.tsx'), 'utf8')
  const expectedKeys = ['volume', 'efficiency', 'explosiveness', 'durability', 'playmaking', 'discipline', 'athleticism', 'versatility']
  for (const key of expectedKeys) {
    assert.ok(dataSrc.includes(`key:'${key}'`), `src/data.tsx missing DNA_DIMS key ${key}`)
  }

  // Strictly decreasing rank-decay weights
  for (let i = 1; i < RANK_DECAY.length; i++) {
    assert.ok(RANK_DECAY[i - 1] > RANK_DECAY[i], 'rank decay weights must be strictly decreasing')
  }

  // Ranking aggressive choice (2) first vs last produces much higher Explosiveness (dim 2)
  const scoreOrder = order => {
    const out = new Array(8).fill(0)
    order.forEach((choice, rankIdx) => {
      for (let d = 0; d < 8; d++) out[d] += RANK_DECAY[rankIdx] * CHOICE_DNA_WEIGHTS[choice][d]
    })
    return out
  }
  const aggFirst = scoreOrder([2, 3, 0, 1])
  const aggLast = scoreOrder([1, 0, 3, 2])
  assert.ok(aggFirst[2] > aggLast[2], 'ranking choice C #1 should boost Explosiveness')
  assert.ok(aggLast[5] > aggFirst[5], 'ranking choice B #1 should boost Discipline')

  // Cosine similarity bounds [0, 100] & symmetry
  const v1 = [88, 76, 91, 64, 85, 52, 90, 72]
  const v2 = [62, 84, 48, 92, 58, 94, 45, 81]
  assert.equal(cosineSimilarityPct(v1, v1), 100)
  assert.equal(cosineSimilarityPct([100, 0, 0, 0, 0, 0, 0, 0], [0, 100, 0, 0, 0, 0, 0, 0]), 0)
  assert.equal(cosineSimilarityPct([0, 0, 0, 0, 0, 0, 0, 0], v1), 0)
  const s12 = cosineSimilarityPct(v1, v2)
  const s21 = cosineSimilarityPct(v2, v1)
  assert.equal(s12, s21)
  assert.ok(s12 >= 0 && s12 <= 100)
})

// ============================================================================
// 6. Tier Badge Threshold Cutoffs Matching catalog.py
// ============================================================================
function productionLevel(percentile) {
  const cutoffs = [45, 70, 85, 95]
  let level = 1
  for (const c of cutoffs) {
    if (percentile >= c) level++
  }
  return level
}

function classifySeasonTier({ percentile, games, amount, workload = false, snaps = 300, isSt = false }) {
  const limited = games < 6
  if (workload) {
    const minSnaps = isSt ? 50 : 200
    return games >= 8 && snaps >= minSnaps && percentile >= 50 ? 2 : 1
  }
  return amount > 0 && !limited ? productionLevel(percentile) : 1
}

test('Tier badge threshold cutoffs match catalog.py production_level (45, 70, 85, 95)', () => {
  const catalogSrc = readFileSync(resolve(ROOT, 'catalog.py'), 'utf8')
  assert.ok(
    catalogSrc.includes('bisect_right((45, 70, 85, 95), percentile)'),
    'catalog.py production_level thresholds changed unexpectedly',
  )

  const cases = [
    [0, 1],
    [44.999, 1],
    [45, 2],
    [69.999, 2],
    [70, 3],
    [84.999, 3],
    [85, 4],
    [94.999, 4],
    [95, 5],
    [100, 5],
  ]
  for (const [pct, expected] of cases) {
    assert.equal(productionLevel(pct), expected, `percentile ${pct} -> tier ${expected}`)
  }

  // Limited game sample (<6 games) caps production tier to Reserve (1)
  assert.equal(classifySeasonTier({ percentile: 98, games: 5, amount: 1200 }), 1)
  assert.equal(classifySeasonTier({ percentile: 98, games: 6, amount: 1200 }), 5)

  // Workload-only positions (OL/ST) cap at Starter (2) with >=8 games, snap minimum, and >=50th pct
  assert.equal(classifySeasonTier({ percentile: 50, games: 8, amount: 1, workload: true, snaps: 200 }), 2)
  assert.equal(classifySeasonTier({ percentile: 49.9, games: 16, amount: 1, workload: true, snaps: 800 }), 1)
  assert.equal(classifySeasonTier({ percentile: 90, games: 7, amount: 1, workload: true, snaps: 500 }), 1)
  assert.equal(classifySeasonTier({ percentile: 75, games: 10, amount: 1, workload: true, snaps: 60, isSt: true }), 2)
})
