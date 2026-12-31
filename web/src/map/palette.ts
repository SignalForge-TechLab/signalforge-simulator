import type { Theme } from './sites.ts'

// 첫 색은 주간 캠퍼스, 두 번째는 야간 네온이다. 색상은 설비의 운전 상태와 독립적이다.
export const paints = {
  scorch: ["#574c47", "#27212a"],
  ember: ["#d96126", "#ff903c"],
  rubble: ['#9a9084', '#4f5262'],
  concrete: ['#c7bca6', '#727386'],
  ash: ['#716b61', '#2b2d3d'],
  char: ['#413f3b', '#161927'],
  rust: ['#a56748', '#654138'],
  earth: ['#ad9e80', '#393948'],
  pole: ['#524738', '#5e5960'],
  insulation: ['#53c3c1', '#3baaa6'],
  stone: ['#ece5d3', '#3c4257'],
  rim: ['#b4cfda', '#385269'],
  ground: ['#ced8ba', '#0c1423'],
  lot: ['#eceee7', '#172247'],
  road: ['#7a8190', '#1b2439'],
  curb: ['#dbdcce', '#323a4d'],
  stripe: ['#f8f6e7', '#526099'],
  water: ['#7bb6c9', '#0c2132'],
  wave: ['#c5e9f3', '#27508b'],
  lawn: ['#a5c07c', '#183338'],
  park: ['#a1ca99', '#112e36'],
  tree: ['#507a53', '#132e31'],
  leaf: ['#75994f', '#214038'],
  lightLeaf: ['#9abb63', '#295045'],
  wood: ['#887465', '#193748'],
  shadow: ['#506479', '#020518'],
  roof: ['#fbfcf8', '#596688'],
  urban: ['#f5e8d1', '#394157'],
  clay: ['#cb7051', '#4a3342'],
  tile: ['#e79f67', '#4e4052'],
  slate: ['#718290', '#34425d'],
  plaster: ['#f8eee1', '#263950'],
  porch: ['#aac0c5', '#18293f'],
  lamp: ['#e4e0d8', '#283451'],
  urbanGlass: ['#69757f', '#151f30'],
  glass: ['#4c5f78', '#294359'],
  panes: ['#526378', '#243649'],
  trim: ['#afc5cd', '#293d72'],
  warm: ['#ffb546', '#ffce76'],
  red: ['#f05542', '#ff735e'],
  greenRoof: ['#569275', '#295e5e'],
  blueRoof: ['#528fc2', '#225287'],
  court: ['#85ba80', '#1f4064'],
  track: ['#d97c55', '#694039'],
  trackLine: ['#ffe0b9', '#674b6a'],
  panel: ['#154282', '#132c56'],
  cell: ['#85c2e9', '#466b98'],
  military: ['#25936a', '#51e6b2'],
  hospital: ['#e65a45', '#ff9883'],
  high_school: ['#397cc6', '#7fbaff'],
  energy: ['#e38a1a', '#ffc054'],
} as const
export type Paint = keyof typeof paints

// 계절은 지도 재질만 바꾼다. 패널·피해 흔적·전력선과 시뮬레이션 값은 유지한다.
export type Season = 'summer' | 'winter'
const snow: Partial<Record<Paint, readonly [string, string]>> = {
  ground: ['#ecf3f6','#475974'], lot: ['#f2f5f6','#506583'],
  lawn: ['#dae7ef','#364864'], park: ['#e6eff3','#354760'],
  curb: ['#f3f8fa','#61728b'], road: ['#8998a7','#222f46'],
  water: ['#98bdcf','#152e47'], tree: ['#59827a','#18353e'],
  leaf: ['#aecbc5','#3b5264'], lightLeaf: ['#f8fdff','#8198ab'],
  roof: ['#ffffff','#a7bfd7'], urban: ['#edf3f8','#768da7'],
  tile: ['#fbf6ec','#8b99ae'], clay: ['#fdfbf8','#8095b2'],
  slate: ['#d7e4ee','#597592'], court: ['#b0ced1','#335563'],
  track: ['#d6b6a7','#604656'], greenRoof: ['#b9dbd8','#53727e'],
  blueRoof: ['#b8d9ef','#496c93'], trim: ['#b4c9d8','#536984'],
  stone: ['#e1eaf1','#51647b'], shadow: ['#6b849c','#071427'],
}

// 새벽과 노을은 밝기에 따라 색을 보간하고, 중간 시각의 지면에 따뜻한 빛을 보탠다.
export function tone(paint: Paint, theme: Theme, daylight = .5, season: Season = 'summer') {
  const [a, b] = (season === 'winter' && snow[paint]) || paints[paint]
  if (theme !== 'twilight') return theme === 'day' ? a : b
  const warm = Math.sin(Math.PI * daylight)
  const rgb = [1,3,5].map(i => Math.max(0, Math.min(255, Math.round(
    parseInt(a.slice(i, i + 2), 16) * daylight + parseInt(b.slice(i, i + 2), 16) * (1 - daylight)
    + warm * (i === 1 ? 27 : i === 3 ? 2 : -6),
  ))))
  return 'rgb(' + rgb.join(',') + ')'
}
