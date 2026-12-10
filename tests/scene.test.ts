import { expect, test } from 'claude-code/testing'

import { buildScene, clockText, DAY, localPhase, pacificOffset, secondsOfDay, seeded as sameSeed } from '../hooks/register'

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

test('the scene stays well under the desktop length limit', async () => {
  // 300 random sessions: the desktop rewrite can double the markup, and past 131,072 it draws nothing.
  // 60,000 doubled is 120,000. Measured 2026-12-09 in Chrome (tags spelled out, CSS and inline styles re-serialized):
  // the worst scene, 57,324 characters, came to 65,631.
  let longest = 0
  for (let seed = 1; seed <= 300; seed++) longest = Math.max(longest, buildScene(seeded(seed), 600).length)
  expect(longest).toBeLessThan(60000)
})

test('the scene holds nothing the engine refuses', async () => {
  const svg = buildScene(seeded(3), 600)
  for (const banned of ['href', '<image', 'CDATA', '<!--', '/*', '<script']) {
    expect(svg.includes(banned)).toBe(false)
  }
  expect(svg.startsWith('<svg')).toBe(true)
})

test('clouds, birds and extras differ between sessions', async () => {
  expect(buildScene(seeded(1), 600)).not.toBe(buildScene(seeded(2), 600))
})

test('the day starts at the local time of day', async () => {
  expect(localPhase(new Date(2026, 11, 9, 0, 0))).toBe(0)
  expect(localPhase(new Date(2026, 11, 9, 12, 0))).toBe(DAY / 2)
  expect(buildScene(seeded(5), 720).includes(`animation-duration:${DAY}s;animation-timing-function:linear;animation-delay:-720s`)).toBe(true)
})

test('no element carries two animated classes, which would cancel one animation', async () => {
  const svg = buildScene(seeded(9), 600)
  const animated = /^(f-(?!wn|av|lt|st)[a-z0-9]+|s-(?!lt|st)[a-z0-9]+|nt|dy|gw|arm|marm|sun|a-[a-z]+)$/
  for (const m of svg.matchAll(/class="([^"]+)"/g)) {
    const hits = (m[1] ?? '').split(' ').filter(c => animated.test(c))
    expect(hits.length <= 1).toBe(true)
  }
})

test('the same seed redraws the same scene at a new time', async () => {
  const a = buildScene(sameSeed(42), 100), b = buildScene(sameSeed(42), 500)
  expect(a.replace(/animation-delay:-[0-9.]+s/g, '')).toBe(b.replace(/animation-delay:-[0-9.]+s/g, ''))
})

test('the balloon is gone', async () => {
  for (let s = 1; s <= 20; s++) expect(buildScene(seeded(s), 600).includes('a-sd')).toBe(false)
})

test('no rainbows', async () => {
  for (let s = 1; s <= 50; s++) expect(buildScene(sameSeed(s), 600).includes('a-rb')).toBe(false)
})

test('no hot air balloon', async () => {
  for (let s = 1; s <= 50; s++) expect(buildScene(sameSeed(s), 600).includes('a-bn')).toBe(false)
})

test('the GS25 shop, the bridge traffic and the boats are in every scene', async () => {
  for (let s = 1; s <= 20; s++) {
    const svg = buildScene(sameSeed(s), 600)
    expect(svg.includes('#0072ce') && svg.includes('#05c3de')).toBe(true)
    expect((svg.match(/class="a-cr"/g) ?? []).length).toBe(2)
    expect((svg.match(/class="a-bt"/g) ?? []).length).toBe(3)
  }
})

test('Pacific time switches at the US daylight-time dates', async () => {
  expect(pacificOffset(Date.UTC(2026, 0, 15))).toBe(-8)
  expect(pacificOffset(Date.UTC(2026, 6, 15))).toBe(-7)
  expect(pacificOffset(Date.UTC(2026, 2, 8, 9, 59))).toBe(-8) // 2026-03-08 01:59 PST
  expect(pacificOffset(Date.UTC(2026, 2, 8, 10, 0))).toBe(-7) // 03:00 PDT
  expect(pacificOffset(Date.UTC(2026, 10, 1, 8, 59))).toBe(-7) // 2026-11-01 01:59 PDT
  expect(pacificOffset(Date.UTC(2026, 10, 1, 9, 0))).toBe(-8) // 01:00 PST
  expect(secondsOfDay(Date.UTC(2026, 11, 9, 15, 30, 5), 9)).toBe(30 * 60 + 5) // 00:30:05 KST
})

test('the clock lines read in 12-hour time', async () => {
  // 2026-12-09 21:47:30 UTC = 1:47 PM PST, 6:47 AM KST
  const ms = Date.UTC(2026, 11, 9, 21, 47, 30)
  expect(clockText(secondsOfDay(ms, pacificOffset(ms)))).toBe('1:47 PM')
  expect(clockText(secondsOfDay(ms, 9))).toBe('6:47 AM')
  expect(clockText(0)).toBe('12:00 AM')
  expect(clockText(12 * 3600 + 5 * 60)).toBe('12:05 PM')
  expect(clockText(23 * 3600 + 59 * 60)).toBe('11:59 PM')
})
