import type { Theme } from './sites.ts'

// 첫 색은 주간 캠퍼스, 두 번째는 야간 네온이다. 색상은 설비의 운전 상태와 독립적이다.
export const paints = {
  rim: ['#b4cfda', '#385269'],
  ground: ['#e0e6df', '#0a1024'],
  lot: ['#eceee7', '#172247'],
  road: ['#adbbc3', '#141d39'],
  curb: ['#e9ebe3', '#243263'],
  stripe: ['#f8f6e7', '#526099'],
  water: ['#a8dceb', '#080e24'],
  wave: ['#c5e9f3', '#27508b'],
  lawn: ['#bfdcae', '#123a39'],
  park: ['#a1ca99', '#112e36'],
  tree: ['#6fac83', '#113947'],
  leaf: ['#98c778', '#1a514d'],
  lightLeaf: ['#b7d883', '#23547a'],
  wood: ['#887465', '#193748'],
  shadow: ['#506479', '#020518'],
  roof: ['#fbfcf8', '#526ba2'],
  urban: ['#e4eae9', '#212b4b'],
  clay: ['#cb7051', '#4a3342'],
  tile: ['#e79f67', '#4e4052'],
  slate: ['#718290', '#34425d'],
  plaster: ['#f8eee1', '#263950'],
  porch: ['#aac0c5', '#18293f'],
  lamp: ['#e4e0d8', '#283451'],
  urbanGlass: ['#b3c4ce', '#121a34'],
  glass: ['#569cb6', '#2489ab'],
  panes: ['#85b6c9', '#65d8e4'],
  trim: ['#afc5cd', '#293d72'],
  warm: ['#ffb546', '#ffce76'],
  red: ['#f05542', '#ff735e'],
  greenRoof: ['#569275', '#3a5988'],
  blueRoof: ['#528fc2', '#294e99'],
  court: ['#85ba80', '#1f4064'],
  track: ['#d9896b', '#392f57'],
  trackLine: ['#ffe0b9', '#674b6a'],
  panel: ['#1f5086', '#0c1851'],
  cell: ['#6bb4da', '#3174bb'],
  military: ['#25936a', '#51e6b2'],
  hospital: ['#e65a45', '#ff9883'],
  high_school: ['#397cc6', '#7fbaff'],
  energy: ['#e38a1a', '#ffc054'],
} as const
export type Paint = keyof typeof paints

// 새벽과 노을은 실제 사용하는 두 팔레트의 채널별 중간색이다.
export function tone(paint: Paint, theme: Theme) {
  const [a, b] = paints[paint]
  if (theme !== 'twilight') return theme === 'day' ? a : b
  const rgb = [1,3,5].map(i => Math.round(
    parseInt(a.slice(i, i + 2), 16) * .5 + parseInt(b.slice(i, i + 2), 16) * .5,
  ))
  return 'rgb(' + rgb.join(',') + ')'
}
