import { atom, read, update } from 'claude-code'
import type { Register, ThemeSetArgs, ThemeStyle } from 'claude-code'

import { makeColors } from './make-colors.js'

// Seoul through a full day: sunrise, a bright afternoon, sunset, a lit-up night. One day and night lasts 12 minutes
// (30 seconds per hour), starting at the local time of day. Clouds, birds and extras are new every session.

type Rnd = () => number
type Pt = [number, number]

export const DAY = 720 // seconds for one full day and night: 12 minutes

// Color tokens: [day, night]. Dawn and dusk tints are mixed from these. Used as .f-name (fill) and .s-name (stroke).
const TOK: Record<string, [string, string]> = {
  sky: ['#cfe2f0', '#141c30'], cl: ['#ffffff', '#3a4561'], cs: ['#e4ecf3', '#2a3349'],
  f2: ['#c9d3dc', '#1b2333'], f1: ['#b7c4c9', '#1f2837'], gr: ['#e6ebe9', '#2e3747'], wl: ['#a9b1b3', '#2b3341'],
  hl: ['#b4bfc4', '#1d2430'], c1: ['#8f98a3', '#10151d'], c2: ['#a8b1ba', '#151b25'], gd: ['#c9b27a', '#2c2b25'],
  gl: ['#e2d3a6', '#3a3a30'], br: ['#9aa3a8', '#1d242e'], rv: ['#b9d2e2', '#101828'],
  ti: ['#5b5650', '#252d38'], th: ['#77716a', '#323b47'], rf: ['#4a4640', '#141920'], wd: ['#7a5a45', '#3a2a22'],
  wh: ['#8c6a52', '#4a362b'], pl: ['#ebe5d8', '#262c35'], sn: ['#d6cdbb', '#2c323b'], sl: ['#9d9484', '#151a21'],
  dg: ['#4d8a7a', '#2a4f4a'], dr: ['#b0473a', '#6e302c'], db: ['#4a6f95', '#2a4565'], co: ['#9c3d33', '#552422'],
  mt: ['#8f7d4f', '#6e6346'], pe: ['#e0702f', '#9a4a24'], lv: ['#4f6d48', '#1f2a22'], gk: ['#d9a92a', '#8a7032'],
  pt: ['#e6a3b4', '#8a6370'], nm: ['#93a89a', '#131b20'], rd: ['#c8372d', '#7a2a25'], bd: ['#2b2926', '#0b0e12'], wt: ['#ffffff', '#a9b1bb'],
}
// Lights and stars keep one color all day.
const FIXED = '.f-wn{fill:#ffe9a8}.f-av{fill:#e0604a}.s-lt{stroke:#ffd889}.f-lt{fill:#ffd889}.s-st{stroke:#ffffff}.f-st{fill:#ffffff}'
const LANTERNS = ['#e58aa0', '#e2b84f', '#7fb38c', '#d9694f']

const hex = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
const mix = (a: string, b: string, t: number) =>
  '#' + hex(a).map((v, i) => Math.round(v + ((hex(b)[i] ?? 0) - v) * t).toString(16).padStart(2, '0')).join('')

// Keyframe stops for the day. The sun is above the hills from about 29% to 71% of the cycle;
// sunrise and sunset colours peak at 31% and 69%, while it is still low in the sky.
const COLOR_STOPS = (p: string, n: string, dw: string, d: string, dk: string) =>
  `0%,22%{${p}:${n}}31%{${p}:${dw}}38%,62%{${p}:${d}}69%{${p}:${dk}}78%,100%{${p}:${n}}`
// Strokes on big shapes change with the light; tiny details keep their day color.
const STROKED = ['gr', 'ti', 'wd', 'lv', 'wt', 'bd', 'rd']
const STILL_STROKES = ['th', 'mt', 'sl', 'db', 'gl']
// Tokens drawn only as outlines need no fill animation.
const STROKE_ONLY = ['gl', 'th', 'sl', 'db', 'gr']

const ANIM =
  '.nf{fill:none}' +
  '.nt{opacity:0}@keyframes nt{0%,22%{opacity:1}30%,70%{opacity:0}78%,100%{opacity:1}}' +
  '.dy{opacity:1}@keyframes dy{0%,25%{opacity:0}33%,67%{opacity:1}75%,100%{opacity:0}}' +
  '.gw{opacity:0}@keyframes gw{0%,22%{opacity:0}31%{opacity:.9}39%,61%{opacity:0}69%{opacity:.95}78%,100%{opacity:0}}' +
  // sun and moon follow an arc that rises and sets in open sky, not behind the corner roofs
  '.arm{transform:translate(800px,340px)}.marm{transform:translate(800px,1150px)}' +
  '@keyframes arm{0%{transform:translate(800px,1150px)}25%{transform:translate(330px,900px)}29%{transform:translate(380px,700px)}33%{transform:translate(450px,560px)}40%{transform:translate(560px,420px)}50%{transform:translate(800px,340px)}60%{transform:translate(1000px,420px)}67%{transform:translate(1060px,580px)}71%{transform:translate(1100px,720px)}75%{transform:translate(1140px,900px)}100%{transform:translate(800px,1150px)}}' +
  '@keyframes marm{0%{transform:translate(800px,340px)}10%{transform:translate(1000px,420px)}17%{transform:translate(1060px,580px)}21%{transform:translate(1100px,720px)}25%{transform:translate(1140px,900px)}50%{transform:translate(800px,1150px)}75%{transform:translate(330px,900px)}79%{transform:translate(380px,700px)}83%{transform:translate(450px,560px)}90%{transform:translate(560px,420px)}100%{transform:translate(800px,340px)}}' +
  '.sun{fill:#fff4cf}@keyframes sun{0%,30%{fill:#ff9a4d}40%,60%{fill:#fff4cf}70%,100%{fill:#ff8a4a}}' +
  '.a-st{animation:st ease-in-out infinite alternate}@keyframes st{from{opacity:.15}to{opacity:.9}}' +
  '.a-ss{opacity:0;animation:ss linear infinite}@keyframes ss{0%{opacity:0;transform:translate(0,0)}2%{opacity:.9}6%,100%{opacity:0;transform:translate(-260px,90px)}}' +
  '.a-cl{animation:cl linear infinite}@keyframes cl{0%{transform:translateX(-1100px);opacity:0}10%,90%{opacity:1}100%{transform:translateX(1100px);opacity:0}}' +
  '.a-bl{animation:bl ease-in-out infinite alternate}@keyframes bl{from{opacity:.15}to{opacity:.95}}' +
  '.a-tw{opacity:0;animation:tw ease-in-out infinite}@keyframes tw{0%,30%{opacity:0}45%,85%{opacity:.85}100%{opacity:0}}' +
  '.a-rf{animation:rf ease-in-out infinite alternate}@keyframes rf{from{opacity:.15;transform:scaleY(.7)}to{opacity:.55;transform:scaleY(1)}}' +
  '.a-fa{opacity:0;animation:fa linear infinite}@keyframes fa{0%{opacity:0;transform:translate(0,0) rotate(0deg)}5%{opacity:.85}22%{transform:translate(-45px,130px) rotate(90deg)}40%{transform:translate(25px,270px) rotate(200deg)}52%{opacity:.6}60%,100%{opacity:0;transform:translate(-15px,430px) rotate(300deg)}}' +
  '.a-mg{opacity:0;animation:mg linear infinite}@keyframes mg{0%{opacity:0;transform:translate(1500px,0)}3%{opacity:1}38%{opacity:1;transform:translate(150px,-70px)}41%,100%{opacity:0;transform:translate(60px,-76px)}}' +
  '.a-fk{animation:fk linear infinite}@keyframes fk{0%{opacity:0;transform:translate(-1300px,40px)}5%{opacity:1}55%{opacity:1;transform:translate(1300px,-40px)}60%,100%{opacity:0;transform:translate(1300px,-40px)}}' +
  '' +
  '.a-wg{animation:wg ease-in-out infinite alternate}@keyframes wg{from{transform:scaleY(1)}to{transform:scaleY(-.5)}}' +
  '.a-sw{animation:sw ease-in-out infinite alternate}@keyframes sw{from{transform:rotate(-1.2deg)}to{transform:rotate(1.5deg)}}' +
  '.a-ch{animation:ch ease-in-out infinite alternate}@keyframes ch{from{transform:rotate(-7deg)}to{transform:rotate(6deg)}}' +
  '.a-ln{animation:ln ease-in-out infinite alternate}@keyframes ln{from{transform:rotate(-4deg)}to{transform:rotate(4deg)}}' +
  '.a-cc{animation:cc ease-in-out infinite alternate}@keyframes cc{from{transform:translate(0,0)}to{transform:translate(-86px,-56px)}}' +
  '.a-cr{animation:cr linear infinite}@keyframes cr{to{transform:translateX(1380px)}}' +
  '.a-bt{animation:bt linear infinite}@keyframes bt{0%{transform:translateX(-300px)}100%{transform:translateX(1900px)}}' +
  '.a-pr{animation:pr linear infinite}@keyframes pr{0%{transform:translateX(-2300px)}100%{transform:translateX(2300px)}}' +
  '.a-gl{animation:gl ease-in-out infinite alternate}@keyframes gl{from{opacity:.12}to{opacity:.38}}'

function dayCss(phase: number, cycle: number): string {
  const A = (name: string) => `animation-name:${name}`
  const sel: string[] = []
  let css = ''
  for (const [k, [d, n]] of Object.entries(TOK)) {
    const dw = mix(mix(d, '#ffb07a', 0.3), n, 0.25)
    const dk = mix(mix(d, '#ff8a5c', 0.38), n, 0.35)
    if (!STROKE_ONLY.includes(k)) {
      sel.push(`.f-${k}`)
      css += `.f-${k}{fill:${d};${A('F' + k)}}@keyframes F${k}{${COLOR_STOPS('fill', n, dw, d, dk)}}`
    }
    if (STROKED.includes(k)) sel.push(`.s-${k}`)
    if (STROKED.includes(k)) css += `.s-${k}{stroke:${d};${A('S' + k)}}@keyframes S${k}{${COLOR_STOPS('stroke', n, dw, d, dk)}}`
    else if (STILL_STROKES.includes(k)) css += `.s-${k}{stroke:${d}}`
  }
  for (const c of ['nt', 'dy', 'gw', 'arm', 'marm', 'sun']) { sel.push(`.${c}`); css += `.${c}{${A(c)}}` }
  return `${sel.join(',')}{animation-duration:${cycle}s;animation-timing-function:linear;animation-delay:-${phase.toFixed(0)}s;animation-iteration-count:infinite}` + css
}

// Two 12-hour clocks, Pacific and Korea, floated over the hanok roof.
// Pacific time follows the US rule since 2007: daylight time from 2:00 on the second Sunday in March to 2:00 on
// the first Sunday in November. Korea stays on UTC+9 all year.
export function pacificOffset(ms: number): number {
  const y = new Date(ms).getUTCFullYear()
  const sunday = (month: number, nth: number) => 1 + ((7 - new Date(Date.UTC(y, month, 1)).getUTCDay()) % 7) + (nth - 1) * 7
  const start = Date.UTC(y, 2, sunday(2, 2), 10), end = Date.UTC(y, 10, sunday(10, 1), 9)
  return ms >= start && ms < end ? -7 : -8
}

// Seconds since midnight at a UTC offset in hours
export function secondsOfDay(ms: number, offset: number): number {
  return ((Math.floor(ms / 1000) + offset * 3600) % 86400 + 86400) % 86400
}

// One clock line, such as "1:47 PM", for seconds since midnight
export function clockText(sec: number): string {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60)
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

export function buildScene(rnd: Rnd, phase = localPhase(), cycle = DAY): string {
  const r = (a: number, b: number) => a + rnd() * (b - a)
  const f = (n: number) => String(Math.round(n))
  const f2 = (n: number) => n.toFixed(2)
  const T = (a: number, b: number) => `animation-duration:${f(r(a, b))}s;animation-delay:-${f(r(0, b))}s`
  const piv = (x: number, y: number, cls: string, st: string, inner: string) =>
    `<g transform="translate(${f(x)} ${f(y)})"><g class="${cls}" style="${st}"><g transform="translate(${f(-x)} ${f(-y)})">${inner}</g></g></g>`
  const dots = (pts: Pt[]) => pts.map(([x, y]) => `M${f(x)} ${f(y)}h0`).join('')
  const dotPath = (cls: string, w: number, pts: Pt[], extra = '') =>
    `<path class="${cls}" stroke-width="${w}" stroke-linecap="round" d="${dots(pts)}"${extra}/>`

  const css = FIXED + ANIM + dayCss(phase, cycle)
  const aq = rnd(), TC = aq < 0.55 ? '#5aa9ff' : aq < 0.85 ? '#5fd38a' : aq < 0.97 ? '#ffd75e' : '#ff5a4f'

  // Sky: day gradient, a warm dawn and dusk layer, a night layer
  const defs = '<defs>' +
    '<linearGradient id="gd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fbde0"/><stop offset=".55" stop-color="#c6e0f0"/><stop offset="1" stop-color="#f1f4ec"/></linearGradient>' +
    '<linearGradient id="gk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5d6cb0"/><stop offset=".45" stop-color="#d98fa0"/><stop offset=".72" stop-color="#ffb070"/><stop offset="1" stop-color="#ffdc96"/></linearGradient>' +
    '<linearGradient id="gn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070d1f"/><stop offset=".7" stop-color="#18223f"/><stop offset="1" stop-color="#2c3557"/></linearGradient>' +
    '<radialGradient id="sh"><stop offset="0" stop-color="#fff3c8" stop-opacity=".9"/><stop offset=".35" stop-color="#ffe6a8" stop-opacity=".35"/><stop offset="1" stop-color="#ffe6a8" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="mh"><stop offset="0" stop-color="#fff8e6" stop-opacity=".22"/><stop offset="1" stop-color="#fff8e6" stop-opacity="0"/></radialGradient>' +
    `<radialGradient id="tg"><stop offset="0" stop-color="${TC}" stop-opacity=".35"/><stop offset="1" stop-color="${TC}" stop-opacity="0"/></radialGradient>` +
    // Window panes on one 8 by 12 grid (the lit windows at night sit in the same cells), smaller on the far rows, floor bands on glass
    '<pattern id="wp" width="8" height="12" patternUnits="userSpaceOnUse"><rect width="4" height="6" fill="#1b2533" opacity=".3"/><rect width="4" height="1" fill="#fff" opacity=".3"/><rect y="8" width="8" height="1" fill="#000" opacity=".06"/></pattern>' +
    '<pattern id="wq" width="6" height="9" patternUnits="userSpaceOnUse"><rect width="3" height="4" fill="#2a3442" opacity=".22"/></pattern>' +
    '<pattern id="fl" width="6" height="5" patternUnits="userSpaceOnUse"><rect width="6" height=".8" fill="#fff" opacity=".28"/></pattern>' +
    '</defs>'
  let sky = defs + `<rect fill="url(#gd)" x="-10" y="-10" width="1620" height="1020"/>` +
    `<rect class="gw" fill="url(#gk)" x="-10" y="-10" width="1620" height="1020"/><rect class="nt" fill="url(#gn)" x="-10" y="-10" width="1620" height="1020"/>`

  // Stars and shooting stars, night only
  const stars: Pt[] = []
  let tw = '', ss = ''
  for (let i = 0; i < 24; i++) stars.push([r(0, 1600), r(10, 520)])
  for (let i = 0; i < 7; i++) tw += `<circle class="f-st a-st" cx="${f(r(0, 1600))}" cy="${f(r(10, 480))}" r="${f2(r(1, 1.8))}" style="${T(4, 14)}"/>`
  for (let i = 0; i < 3; i++) ss += `<g transform="translate(${f(r(500, 1600))} ${f(r(40, 260))})"><g class="a-ss" style="${T(18, 50)}"><path class="s-st" stroke-width="1.6" stroke-linecap="round" d="M0 0l46-16"/></g></g>`
  sky += `<g class="nt">${dotPath('s-st', 2, stars, ' opacity=".45"')}${tw}${ss}</g>`

  // Sun and moon ride one wheel below the horizon; the moon's phase is random each session
  sky += `<g class="arm"><circle fill="url(#sh)" r="190"/><circle class="sun" r="50"/></g>`
  const full = rnd() < 0.15, rx = r(4, 32), gibbous = rnd() < 0.5, flip = rnd() < 0.5 ? -1 : 1
  const moon = full ? '<circle fill="#fbf4dc" r="36"/>'
    : `<path fill="#fbf4dc" transform="scale(${flip} 1)" d="M0-36A36 36 0 0 1 0 36A${f(rx)} 36 0 0 ${gibbous ? 1 : 0} 0-36Z"/>`
  sky += `<g class="marm"><circle fill="url(#mh)" r="90"/>${moon}</g>`


  // Clouds: puffy cumulus and thin streaks, all different, tinted by the time of day
  let clouds = ''
  const nClouds = 6 + Math.floor(rnd() * 3)
  const g = (n: number) => Math.round(n)
  for (let i = 0; i < nClouds; i++) {
    const x = r(-100, 1600), s = r(0.45, 1.35)
    let c = ''
    if (rnd() < 0.3) {
      const y = r(40, 230)
      for (let k = 0; k < 2 + Math.floor(rnd() * 2); k++) c += `<rect class="f-cl" x="${g(x + r(-40, 60))}" y="${g(y + k * r(6, 12))}" width="${g(r(160, 340) * s)}" height="${g(r(3, 6))}" rx="3"/>`
      clouds += `<g class="a-cl" style="${T(500, 900)}"><g opacity="${f2(r(0.4, 0.7))}">${c}</g></g>`
    } else {
      const y = r(110, 470), w = r(130, 280) * s, h = 22 * s, n = 3 + Math.floor(rnd() * 3)
      c += `<rect class="f-cs" x="${g(x + 6)}" y="${g(y - 6 * s)}" width="${g(w - 12)}" height="${g(10 * s)}" rx="${g(5 * s)}"/><rect class="f-cl" x="${g(x)}" y="${g(y - h - 3 * s)}" width="${g(w)}" height="${g(h)}" rx="${g(h / 2)}"/>`
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, rr = h * (0.75 + Math.sin(Math.PI * t)) * r(0.85, 1.15)
        c += `<circle class="f-cl" cx="${g(x + w * t + r(-6, 6))}" cy="${g(y - 3 * s - rr * 0.9)}" r="${g(rr)}"/>`
      }
      clouds += `<g class="a-cl" style="${T(260, 700)}"><g opacity="${f2(r(0.75, 1))}">${c}</g></g>`
    }
  }

  // Bukhansan ridges and the fortress wall
  const RY = (x: number) => 772 - 95 * Math.exp(-(((x - 380) / 110) ** 2)) - 70 * Math.exp(-(((x - 610) / 150) ** 2)) - 45 * Math.exp(-(((x - 180) / 90) ** 2)) - 35 * Math.exp(-(((x - 900) / 120) ** 2)) + 6 * Math.sin(x / 37)
  const RY2 = (x: number) => 724 - 125 * Math.exp(-(((x - 300) / 160) ** 2)) - 85 * Math.exp(-(((x - 760) / 200) ** 2)) - 60 * Math.exp(-(((x - 1460) / 180) ** 2)) + 5 * Math.sin(x / 53)
  const rp = (fn: (x: number) => number, step: number) => {
    let d = `M-10 1000L-10 ${f(fn(-10))}`
    for (let x = 0; x <= 1620; x += step) d += `L${x} ${f(fn(x))}`
    return d + 'L1620 1000Z'
  }
  let gran = ''
  for (const x of [340, 356, 371, 386, 401, 417, 590, 606, 622]) gran += `M${x} ${f(RY(x) + 4)}l${f(r(-5, 5))} ${f(r(18, 46))}`
  let wt = '', wb = '', mer = ''
  for (let x = 110; x <= 720; x += 6) {
    wt += `${x === 110 ? 'M' : 'L'}${x} ${f(RY(x) - 9)}`
    wb = `L${x} ${f(RY(x) - 1)}` + wb
  }
  for (let x = 112; x <= 716; x += 13) mer += `M${x} ${f(RY(x) - 9)}v-5h7v5z`
  const hills = `<path class="f-f2" d="${rp(RY2, 20)}"/><path class="f-f1" d="${rp(RY, 10)}"/><path class="s-gr nf" stroke-width="2" stroke-linecap="round" d="${gran}"/><path class="f-wl" d="${wt}${wb}Z${mer}"/>`

  // Namsan: trees, lit walking paths, the cable car, and N Seoul Tower lit at night in the colour
  // that reports the day's air quality (blue clean, green moderate, yellow poor, red very poor)
  const hillY = (x: number) => {
    const t = x < 1080 ? (x - 900) / 180 : (x - 1080) / 182
    return x < 1080 ? (1 - t) ** 2 * 826 + 2 * t * (1 - t) * 742 + t * t * 738 : (1 - t) ** 2 * 738 + 2 * t * (1 - t) * 742 + t * t * 820
  }
  let trees = '', walk: Pt[] = []
  for (let x = 904; x < 1258; x += r(11, 16)) {
    const rr = r(5, 9), y = hillY(x) + rr * 0.4
    if (Math.abs(x - 1080) > 12) trees += `M${f(x - rr)} ${f(y)}a${f(rr)} ${f(rr)} 0 1 0 ${f(2 * rr)} 0a${f(rr)} ${f(rr)} 0 1 0 ${f(-2 * rr)} 0`
  }
  for (let x = 915; x < 1250; x += r(14, 22)) walk.push([x, hillY(x) + r(14, 40)])
  let cab = ''
  for (const d of [0, 0.5]) cab += `<g transform="translate(1176 802)"><g class="a-cc" style="animation-duration:60s;animation-delay:-${f(60 * d)}s"><path class="s-wd" stroke-width="1" d="M0 0v-4"/><path class="f-dr" d="M-4 0h8v6h-8z"/><g class="nt"><path class="f-wn" d="M-3 1h6v2h-6z"/></g></g></g>`
  const tower = `<path class="f-hl" d="M900 1000L900 826Q990 742 1080 738Q1170 742 1262 820L1262 1000Z"/><path class="f-nm" d="${trees}"/>` +
    `<g class="nt">${dotPath('s-lt', 2.2, walk, ' opacity=".85"')}</g><path class="s-wd nf" stroke-width="1" d="M1176 798L1090 742"/>${cab}` +
    `<path class="f-hl" d="M1072 742L1075.5 654H1084.5L1088 742ZM1063 656h34l-3-6h-28zM1065 650h30v-20h-30zM1062 630h36l-4-9h-28zM1070 621h20v-12h-20zM1077 609V556h6V609ZM1078.4 556V510h3.2V556Z"/>` +
    `<circle class="f-av a-bl" cx="1080" cy="508" r="3" style="${T(2.5, 4.5)}"/>` +
    `<g class="nt"><circle fill="url(#tg)" cx="1080" cy="600" r="90"/><path fill="${TC}" d="M1065 638h30v6h-30zM1063 652h34v3h-34zM1077 609h6v-50h-6z" opacity=".9"/></g>`

  // Skyline: apartment rows, the 63 Building, Lotte World Tower; windows light up at night
  let lit = '', twk = ''
  const W = (x: number, y: number, w: number, h: number, p: number, t: number) => {
    for (let wy = Math.ceil((y + 6) / 12) * 12; wy < h + y - 6 && wy < 898; wy += 12) {
      for (let wx = Math.ceil((x + 3) / 8) * 8; wx < x + w - 5; wx += 8) {
        const q = rnd()
        if (q < t) twk += `<rect class="f-wn a-tw" x="${f(wx)}" y="${f(wy)}" width="4" height="6" style="${T(8, 28)}"/>`
        else if (q < p) lit += `M${f(wx)} ${f(wy)}h4v6h-4z`
      }
    }
  }
  let back = '', front = '', avx = '', lite = '', shade = '', far2 = ''
  for (let x = -20; x < 1620;) {
    const w = r(40, 80), h = r(80, 170), top = 905 - h
    back += `M${f(x)} 905V${f(top)}H${f(x + w)}V905Z`
    if (rnd() < 0.35) back += `M${f(x + w * 0.3)} ${f(top)}v-${f(r(6, 14))}h${f(w * 0.3)}V${f(top)}Z`
    for (let wy = Math.ceil((top + 6) / 9) * 9; wy < 890; wy += 9) {
      for (let wx = Math.ceil((x + 3) / 6) * 6; wx < x + w - 4; wx += 6) if (rnd() < 0.016) far2 += `M${wx} ${wy}h3v4h-3z`
    }
    x += w + r(0, 6)
  }
  const apt = (x0: number, n: number, h: number) => {
    for (let i = 0; i < n; i++) {
      const x = x0 + i * r(52, 62), w = r(40, 48), hh = h * r(0.92, 1.05)
      front += `M${f(x)} 905V${f(905 - hh)}h${f(w)}V905ZM${f(x + 5)} ${f(905 - hh)}v-${f(r(5, 9))}h${f(w * 0.4)}V${f(905 - hh)}Z`
      lite += `M${f(x)} ${f(905 - hh)}h2V905h-2Z`
      shade += `M${f(x + w - 6)} ${f(905 - hh)}h6V905h-6Z`
      if (hh > 160 && rnd() < 0.5) avx += `<circle class="f-av a-bl" cx="${f(x + w / 2)}" cy="${f(903 - hh)}" r="1.8" style="${T(2.5, 5)}"/>`
      W(x, 905 - hh, w, hh, 0.055, 0.002)
    }
  }
  apt(-10, 4, 150); apt(560, 5, 165); apt(790, 3, 95); apt(1250, 4, 175)
  front += 'M440 905V592h34V905ZM486 905V665h28V905ZM518 905V864l22-14l22 14V905Z'
  W(444, 600, 26, 305, 0.1, 0.01); W(488, 672, 24, 233, 0.1, 0.01); W(1470, 560, 32, 345, 0.13, 0.01)
  const parc = `<path class="f-rd" d="M439 592h2v313h-2zM473 592h2v313h-2zM485 665h2v240h-2zM513 665h2v240h-2z"/>` +
    `<path class="s-rd nf" stroke-width="1.6" d="M441 594h32l-32 16h32M487 667h26l-26 13h26M518 864l11-9l11 9l11-9l11 9"/>`
  const avs = `<circle class="f-av a-bl" cx="457" cy="588" r="2.4" style="${T(2.5, 5)}"/><circle class="f-av a-bl" cx="500" cy="661" r="2.2" style="${T(2.5, 5)}"/><circle class="f-av a-bl" cx="1487" cy="428" r="2.6" style="${T(2.5, 5)}"/>`
  const sixty = `<path class="f-gd" d="M350 905L357 676L376 662L384 676L390 905Z"/><path class="s-gl" stroke-width="1" d="M362 690L364 900M371 680L372 900M379 684L380 900"/>`
  const lotte = `<path class="f-c1" d="M1468 905L1473 640Q1478 520 1486 432L1488 432Q1496 520 1501 640L1506 905Z"/><path class="f-sky" d="M1485.6 448h2.8v18h-2.8z"/>`
  const crown = `<g class="nt"><path class="f-wn" opacity=".8" d="M1484 452h6v3h-6zM1482 470h10v3h-10zM1480 490h14v3h-14zM1479 510h16v3h-16z"/></g>`
  const gs25 = `<rect fill="#cfe2ea" x="568" y="896" width="30" height="9"/><path stroke="#9fb4bd" stroke-width=".8" d="M578 896v9M588 896v9"/>` +
    `<g class="nt"><rect fill="#fff1c9" x="568" y="896" width="30" height="9"/><rect fill="#bfe6ff" opacity=".25" x="564" y="886" width="38" height="20"/></g>` +
    `<rect fill="#eaf6fc" x="567" y="889" width="32" height="7"/><g fill="none" stroke-width="1.1"><path stroke="#0072ce" d="M574 890.5h-3v4.2h3v-2h-1.2M578.5 890.5h-3v2.1h3v2.1h-3"/>` +
    `<path stroke="#05c3de" d="M580 890.5h3v2.1h-3v2.1h3M587.5 890.5h-3v2.1h3v2.1h-3"/></g><circle fill="#05c3de" cx="589.6" cy="889.9" r=".6"/>`
  const far = `<path class="f-c2" d="${back}"/><path fill="url(#wq)" d="${back}"/><g class="nt"><path class="f-wn" opacity=".4" d="${far2}"/></g>`
  const city = `${sixty}<path fill="url(#fl)" d="M350 905L357 676L376 662L384 676L390 905Z"/>${lotte}<path fill="url(#fl)" d="M1468 905L1473 640Q1478 520 1486 432L1488 432Q1496 520 1501 640L1506 905Z"/>${crown}<path class="f-c1" d="${front}"/><path fill="url(#wp)" d="${front}"/><path fill="#fff" opacity=".12" d="${lite}"/><path fill="#000" opacity=".14" d="${shade}"/>${parc}<g class="nt"><path class="f-wn" opacity=".6" d="${lit}"/>${twk}</g>${gs25}${avs}${avx}`

  // Han River and a bridge whose lamps come on at night
  let river = `<rect class="f-rv" x="-10" y="905" width="1640" height="100"/><rect class="f-br" x="-10" y="913" width="1640" height="6"/>`
  let piers = ''
  for (let x = 40; x < 1600; x += 130) piers += `M${x} 919h8v90h-8z`
  river += `<path class="f-br" d="${piers}"/>`
  const lights: Pt[] = [], refl = ['', '', '']
  for (let x = 20, i = 0; x < 1600; x += 44, i++) {
    lights.push([x, 911])
    refl[i % 3] += `M${x - 1} 926h2v${f(r(16, 34))}h-2z`
  }
  let lamps = dotPath('s-lt', 3.6, lights, ' opacity=".9"')
  for (const d of refl) lamps += piv(0, 926, 'a-rf', T(3, 7), `<path class="f-lt" d="${d}"/>`)
  river += `<g class="nt">${lamps}</g>`
  let rip = ''
  for (let i = 0; i < 10; i++) rip += `M${f(r(0, 1600))} ${f(r(935, 995))}h${f(r(10, 34))}`
  river += `<path class="s-wt nf" stroke-width="1.4" stroke-linecap="round" opacity=".35" d="${rip}"/>`
  river += `<g transform="translate(0 948)"><g class="a-bt" style="${T(380, 600)}"><path class="f-wt" d="M0 0h70l-8 10h-56z"/><path class="f-c1" d="M12 0v-9h40v9z"/>` +
    `<g class="nt"><path class="f-wn" d="M15-7h5v4h-5zM24-7h5v4h-5zM33-7h5v4h-5zM42-7h5v4h-5z"/></g></g></g>`

  // Traffic on the bridge: two lanes of cars, headlights one way and tail lights the other after dark
  const lane = (y: number, dash: string, back: boolean, night: string) =>
    `<g transform="translate(${back ? 1600 : 0} ${y}) scale(${back ? -1 : 1} 1)"><g class="a-cr" style="${T(70, 110)}">` +
    `<path class="s-c1 nf" stroke-width="3" stroke-dasharray="${dash}" d="M-1380 0h2990"/><g class="nt"><path stroke="${night}" stroke-width="2" stroke-dasharray="${dash}" d="M-1380 0h2990"/></g></g></g>`
  river += lane(909, '7 39 5 61 8 33 6 71 9 49', false, '#ffe6a6') + lane(911.5, '6 53 8 41 7 67 5 37 6 45', true, '#ff6a5a')
  // More boats: a water taxi heading upriver, a small ferry downriver
  const boat = (x: number, y: number, back: boolean, hull: string, cabin: string, win: string, t: string) =>
    `<g transform="translate(${back ? 1600 - x : x} ${y}) scale(${back ? -1 : 1} 1)"><g class="a-bt" style="${t}"><path class="f-wt" d="${hull}"/><path class="f-c1" d="${cabin}"/><g class="nt"><path class="f-wn" d="${win}"/></g></g></g>`
  river += boat(0, 978, true, 'M0 0h30l-5 7h-22z', 'M7 0v-6h14v6z', 'M9-5h4v3h-4zM15-5h4v3h-4z', T(260, 380)) +
    boat(0, 962, false, 'M0 0h48l-6 8h-38z', 'M8 0v-7h26v7z', 'M10-6h5v3h-5zM18-6h5v3h-5zM26-6h5v3h-5z', T(420, 640))

  // Fliers: a magpie, a flock in V formation, a plane with blinking lights
  const magpie = `<g transform="translate(0 330)"><g class="a-mg" style="${T(80, 130)}"><path class="f-bd" d="M0 0C6-5 15-5 20-1L44 3L42 6L19 4C12 7 4 5 0 0Z"/><path class="f-wt" d="M8 1C11-2 15-2 18 0C14 3 10 3 8 1Z"/><g transform="translate(12 -1)"><g class="a-wg" style="animation-duration:${f2(r(0.9, 1.3))}s"><path class="f-bd" d="M-4 0Q2-15 12-20Q10-8 6 0Z"/><path class="f-wt" d="M0-3Q4-11 9-14Q7-7 5-3Z"/></g></g></g></g>`
  let birds = ''
  const nb = 5 + Math.floor(rnd() * 4)
  for (let i = 0; i < nb; i++) {
    const k = Math.ceil(i / 2), bx = -k * 20, by = (i % 2 ? -1 : 1) * k * 12
    birds += piv(bx, by, 'a-wg', `animation-duration:${f2(r(0.7, 1.1))}s`, `<path class="s-bd nf" stroke-width="1.8" stroke-linecap="round" d="M${bx - 8} ${by}q4-6 8 0q4-6 8 0"/>`)
  }
  const flock = `<g class="dy"><g transform="translate(${f(r(500, 1100))} ${f(r(150, 330))})"><g class="a-fk" style="${T(110, 190)}">${birds}</g></g></g>`
  let plane = ''
  const np = 2 + Math.floor(rnd() * 2)
  for (let k = 0; k < np; k++) {
    const dir = rnd() < 0.5 ? 1 : -1, sc = r(0.6, 1.1)
    plane += `<g transform="translate(800 ${f(r(60 + k * 90, 130 + k * 90))}) scale(${f2(dir * sc)} ${f2(sc)})"><g class="a-pr" style="${T(160, 320)}">` +
      `<g class="dy"><path class="s-wt nf" stroke-width="2" stroke-linecap="round" opacity=".5" d="M-30 0h-${f(r(120, 260))}"/></g>` +
      `<path class="f-c1" d="M0 0l-6-3h-22l-4-5h-3l1 5h-4v6h4l-1 5h3l4-5h22z"/>` +
      `<circle class="f-av a-bl" cx="-20" cy="-1" r="1.6" style="animation-duration:1.2s"/><circle class="f-st a-bl" cx="-33" cy="0" r="1.3" style="animation-duration:1.7s"/></g></g>`
  }

  // Left corner: hanok gate with a persimmon branch
  const gate = () => {
    let o = `<rect class="f-pl" x="-10" y="860" width="84" height="140"/><g class="s-sl">`
    for (let y = 905; y < 1000; y += 18) for (let x = -6 + (y % 36 ? 9 : 0); x < 72; x += 20) o += `<ellipse class="f-sn" cx="${x}" cy="${y}" rx="8" ry="6"/>`
    o += '</g>'
    let cope = ''
    for (let x = -8; x < 78; x += 8) cope += `M${x} 850v12`
    o += `<path class="f-rf" d="M-10 846Q32 856 78 850L78 864L-10 864Z"/><path class="s-ti" stroke-width="3" stroke-linecap="round" d="${cope}"/>`
    o += `<path class="f-wd" d="M84 826h18v152h-18zM262 826h18v152h-18zM70 812h222v16h-222zM102 838h160v8h-160z"/><path class="f-wh" d="M103 846h78v130h-78zM183 846h78v130h-78z"/>`
    let pl = ''
    for (let x = 116; x < 262; x += 13) if (x !== 181) pl += `M${x} 848v126`
    o += `<path class="s-wd" stroke-width="1.4" d="${pl}M182 846v130"/>`
    const studs: Pt[] = []
    for (const y of [860, 905, 950]) for (let x = 110; x < 258; x += 13) if (Math.abs(x - 182) > 4) studs.push([x, y])
    o += dotPath('s-mt', 3.6, studs)
    o += `<path class="s-mt nf" stroke-width="1.6" d="M167 912a5 5 0 1 0 10 0a5 5 0 1 0-10 0M187 912a5 5 0 1 0 10 0a5 5 0 1 0-10 0"/>`
    o += `<path class="f-sn" d="M56 976h252v24h-252z"/><path class="s-sl" stroke-width="1.2" d="M110 976v24M170 976v24M230 976v24M290 976v24"/>`
    o += `<path class="f-rf" d="M4 760Q28 794 70 800L284 800Q326 794 350 760Q336 770 306 744L296 726L58 726L48 744Q18 770 4 760Z"/>`
    let rib = ''
    const caps: Pt[] = []
    for (let x = 62; x <= 292; x += 8.5) {
      rib += `M${f(x)} 730L${f(x + (x - 177) * 0.06)} 797`
      caps.push([x + (x - 177) * 0.06, 800])
    }
    o += `<path class="s-ti" stroke-width="3.6" stroke-linecap="round" d="${rib}"/>` + dotPath('s-th', 6.6, caps)
    let raf = ''
    for (let x = 70; x <= 286; x += 9) raf += `M${x - 2.5} 803h5v7h-5z`
    o += `<path class="f-wh" d="${raf}"/>`
    o += `<path class="f-ti" d="M50 712h254v16h-254zM50 712q-12-2-16-16q10 4 18 4zM304 712q12-2 16-16q-10 4-18 4z"/>`
    let br = `<path class="s-wd nf" stroke-width="6" stroke-linecap="round" d="M-10 640Q110 598 236 668Q270 688 300 712"/><path class="s-wd nf" stroke-width="3" stroke-linecap="round" d="M120 624Q150 600 170 586M200 650Q214 628 232 620M60 624Q70 606 66 590"/>`
    for (const [x, y, a] of ([[90, 612, -30], [160, 596, 20], [214, 624, -10], [250, 676, 30], [40, 630, 15]] as [number, number, number][])) br += `<path class="f-lv" transform="translate(${x} ${y}) rotate(${a})" d="M0 0C6-10 22-12 30-2C22 6 8 8 0 0Z"/>`
    let calyx = ''
    for (const [x, y] of ([[100, 640], [146, 632], [182, 646], [226, 662], [270, 694], [168, 604]] as Pt[])) {
      br += `<circle class="f-pe" cx="${x}" cy="${y}" r="9"/>`
      calyx += `M${x - 4} ${y - 8}l4 3l4-3M${x} ${y - 9}v4`
    }
    br += `<path class="s-lv nf" stroke-width="1.6" stroke-linecap="round" d="${calyx}"/>`
    return o + piv(-10, 640, 'a-sw', T(12, 20), br)
  }

  // Right corner: palace eaves with dancheong, wind chime and lotus lanterns that glow after dark
  const palace = () => {
    let o = `<path class="f-co" d="M1380 800h16v200h-16zM1545 800h16v200h-16z"/><path class="f-wd" d="M1300 792h330v12h-330z"/><path class="f-dg" d="M1196 700Q1236 754 1322 770L1630 778L1630 794L1322 786Q1228 770 1190 712Z"/>`
    let dia = ''
    const blue: Pt[] = []
    for (let x = 1334; x < 1620; x += 18) { dia += `M${x} 782l5-4l5 4l-5 4z`; blue.push([x + 9, 782]) }
    o += `<path class="f-dr" d="${dia}"/>` + dotPath('s-db', 3.2, blue)
    let brk = ''
    for (let x = 1336; x < 1620; x += 34) brk += `M${x} 790h16v6h-3v5h-10v-5h-3z`
    o += `<path class="f-wh" d="${brk}"/>`
    o += `<path class="f-rf" d="M1186 686Q1228 744 1320 760L1630 768L1630 560L1402 560Q1300 622 1186 686Z"/>`
    let rib = ''
    const caps: Pt[] = []
    for (let x = 1330; x <= 1622; x += 9) {
      rib += `M${x} 566L${x} ${f(760 + (x - 1320) * 0.026 - 3)}`
      caps.push([x, 762 + (x - 1320) * 0.026])
    }
    for (let t = 0.06; t < 0.98; t += 0.075) {
      const ex = (1 - t) ** 2 * 1186 + 2 * t * (1 - t) * 1228 + t * t * 1320
      const ey = (1 - t) ** 2 * 686 + 2 * t * (1 - t) * 744 + t * t * 760
      rib += `M${f(ex)} ${f(ey - 3)}L${f(ex + (1400 - ex) * 0.42)} ${f(ey - (ey - 562) * 0.62)}`
      caps.push([ex, ey])
    }
    o += `<path class="s-ti" stroke-width="3.4" stroke-linecap="round" d="${rib}"/>` + dotPath('s-th', 6.4, caps)
    o += `<path class="f-ti" d="M1398 546h232v16h-232zM1398 546q-14-2-18-20q12 6 20 6zM1186 686q-12-8-10-26q6 12 14 18z"/>`
    o += piv(1186, 688, 'a-ch', T(5, 9), `<path class="s-mt" stroke-width="1.4" d="M1186 688v26M1186 727v8"/><path class="f-mt" d="M1179 714h14l-2 13h-10zM1186 735q8 5 0 15q-8-5 0-15zM1186 750l-4 6h8z"/>`)
    const rope = (t: number): Pt => [(1 - t) ** 2 * 1236 + 2 * t * (1 - t) * 1300 + t * t * 1378, (1 - t) ** 2 * 774 + 2 * t * (1 - t) * 836 + t * t * 802]
    o += `<path class="s-wd nf" stroke-width="1.2" d="M1236 774Q1300 836 1378 802"/>`
    let glow = ''
    ;[0.18, 0.42, 0.66, 0.88].forEach((t, i) => {
      const [x, y] = rope(t), c = LANTERNS[i] ?? '#e2b84f'
      glow += `<circle class="a-gl" fill="${c}" cx="${f(x)}" cy="${f(y + 20)}" r="20" style="${T(4, 8)}"/>`
      o += piv(x, y, 'a-ln', T(4, 8), `<path class="s-wd" stroke-width="1" d="M${f(x)} ${f(y)}v9"/><ellipse fill="${c}" cx="${f(x)}" cy="${f(y + 19)}" rx="11" ry="9.5"/><path class="s-wt nf" stroke-width="1" opacity=".55" d="M${f(x - 10)} ${f(y + 17)}q5-10 10-12q5 2 10 12M${f(x - 6)} ${f(y + 23)}q6-9 6-14q0 5 6 14"/><path stroke="${c}" stroke-width="1.6" d="M${f(x)} ${f(y + 28)}v12"/>`)
    })
    return `<g class="nt">${glow}</g>` + o
  }

  // Falling ginkgo leaves and cherry petals
  const GK = 'M0 0L-1-15C-11-18-17-27-16-35C-11-40-4-40-1-36L0-31L1-36C4-40 11-40 16-35C17-27 11-18 1-15Z'
  const GV = '<path stroke="#6b4f14" opacity=".35" stroke-width=".6" d="M0-15L-12-33M0-15l-6-22M0-15l6-22M0-15L12-33"/>'
  const PT = 'M0 0C-4-4-4-10 0-12C4-10 4-4 0 0Z'
  const drop = (x: number, y: number, d: string, cls: string, s: number, a: number, b: number) =>
    `<g transform="translate(${f(x)} ${f(y)})"><g class="a-fa" style="${T(a, b)}"><g transform="scale(${f2(s)})"><path class="${cls}" d="${d}"/>${d === GK ? GV : ''}</g></g></g>`
  let fl = '', fr = ''
  for (let i = 0; i < 3; i++) {
    fl += drop(r(40, 400), r(420, 560), GK, 'f-gk', r(0.9, 1.3), 30, 55)
    fr += drop(r(1200, 1560), r(420, 540), GK, 'f-gk', r(0.9, 1.3), 30, 55)
  }
  for (let i = 0; i < 2; i++) {
    fl += drop(r(40, 400), r(420, 560), PT, 'f-pt', r(1, 1.4), 26, 48)
    fr += drop(r(1200, 1560), r(420, 560), PT, 'f-pt', r(1, 1.4), 26, 48)
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><style>${css}</style>` +
    `<svg width="100%" height="100%" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice">${sky}${clouds}${plane}${flock}${hills}${far}${tower}${city}${river}${magpie}</svg>` +
    `<svg width="100%" height="72%" y="28%" viewBox="0 380 460 620" preserveAspectRatio="xMinYMax meet">${gate()}${fl}</svg>` +
    `<svg width="100%" height="72%" y="28%" viewBox="1140 380 460 620" preserveAspectRatio="xMaxYMax meet">${palace()}${fr}</svg></svg>`
}

// Seconds into the cycle that match the local clock: midnight is 0, noon is half way.
export function localPhase(now = new Date()): number {
  return ((now.getHours() * 60 + now.getMinutes()) / 1440) * DAY
}

const { theme, problems } = makeColors({
  label: 'Seoul',
  only: 'dark',
  roles: { accent: '#4caf7d', danger: '#d0645a', success: '#6fbf73', warning: '#d6a54a', pro: '#9b86c9' },
  // Dark green throughout: deep pine panels, mint-white text.
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0a1410',
        'surface-1': '#0f1e17',
        'surface-2': '#14271e',
        'surface-3': '#14271e',
        'text-primary': '#e2f0e7',
        'text-secondary': '#aecabb',
        'text-muted': '#84a393',
      },
    },
  },
})

const STYLE: ThemeStyle = {
  UserMessage: { backgroundColor: 'surface-2', radius: 12, padding: 12 },
  AssistantMessage: { backgroundColor: 'surface-1', radius: 12, paddingX: 14, paddingY: 10 },
  ToolUse: { backgroundColor: 'surface-1', radius: 8, paddingX: 8 },
}

// A seeded random source: the same seed draws the same clouds, planes and lights.
export function seeded(seed: number): Rnd {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

// Dark green panes at 0.6 over the scene, day and night.
const LOOK: ThemeSetArgs = { colors: theme, backdrop: { scene: 'seoul', glass: { blur: 0, tint: '#0a1410', opacity: 0.6 } } }

const minute = atom({ plugin: 'seoul-backdrop', key: 'minute' } as const, 0)

let seed = Math.floor(Math.random() * 4294967296)
let scene = buildScene(seeded(seed), localPhase())

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    seed = Math.floor(Math.random() * 4294967296)
    scene = buildScene(seeded(seed), localPhase())
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
    if (unpainted !== undefined) $.ui.toast(unpainted)
    let set
    try {
      set = await $.theme.set({ ...LOOK, style: STYLE })
    } catch (error) {
      $.ui.log(String(error))
      set = await $.theme.set(LOOK)
    }
    if (!set.isDrawn) $.ui.status(set.reason)
    // Redraw the clocks when the minute turns: checked every 5 seconds
    $.clock.every(5000, async () => {
      const now = Math.floor((await $.clock.now()) / 60000)
      if (now !== (await read($, minute))) await update($, minute, () => now)
    })
    return next(e)
  })

  // Pacific and Korea time floated up and left from an empty cell beside the message box (width 0, so it always
  // fits), over the hanok roof. The app caps how high a floating box can reach.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    await read($, minute)
    const ms = await $.clock.now()
    const { Box, Text } = $.ui.resolve(e)
    const { floatRows, floatColumns, maxColumns } = e.props
    return (
      <Box width={0}>
        <Box position="absolute" anchor="above" bottom={Math.max(0, floatRows - 3)} left={-Math.max(0, floatColumns - maxColumns)}
          flexDirection="column" backgroundColor="surface-2" paddingX={1}>
          <Text color="text-secondary">{`PT  ${clockText(secondsOfDay(ms, pacificOffset(ms))).padStart(8)}`}</Text>
          <Text color="text-secondary">{`KST ${clockText(secondsOfDay(ms, 9)).padStart(8)}`}</Text>
        </Box>
      </Box>
    )
  })

  // Your messages sit at the far right, Claude's at the far left, like a chat app (desktop app only).
  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    if (e.surface !== 'desktop') return next(e)
    const kind = e.props.origin.kind
    if (kind !== 'composer' && kind !== 'bridge') return next(e)
    const { Box } = $.ui.resolve(e)
    const row = await next(e)
    return (
      <Box flexDirection="row" justifyContent="flex-end">
        <Box flexGrow={1} minWidth="20%" />
        <Box flexShrink={1}>{row}</Box>
      </Box>
    )
  })

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (e.surface !== 'desktop') return next(e)
    const { Box } = $.ui.resolve(e)
    const row = await next(e)
    return (
      <Box flexDirection="row" justifyContent="flex-start">
        <Box flexShrink={1}>{row}</Box>
        <Box flexGrow={1} minWidth="12%" />
      </Box>
    )
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') return next(e)
    if (e.props.scene !== 'seoul') return next(e)
    const { Svg } = $.ui.resolve(e)
    // Redrawn from the time now each time the app asks, so the sky starts from the right moment
    scene = buildScene(seeded(seed), localPhase())
    return <Svg source={scene} alt="Seoul through a day: sunrise, afternoon clouds, sunset and a lit-up night over a hanok gate, palace eaves, Namsan Tower and the Han River" />
  })
}
