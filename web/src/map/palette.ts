// 첫 색이 주간, 두 번째가 야간이다. 색상은 설비의 운전 상태와 독립적이다.
export const paints = {
  rim: ['#b4cfda', '#385269'],
  ground: ['#e0e6df', '#18283b'],
  lot: ['#eceee7', '#25354a'],
  road: ['#adbbc3', '#384960'],
  curb: ['#e9ebe3', '#56657a'],
  stripe: ['#f8f6e7', '#8c9eae'],
  water: ['#a8dceb', '#0b273c'],
  wave: ['#c5e9f3', '#1d465b'],
  lawn: ['#bfdcae', '#154038'],
  park: ['#a1ca99', '#164339'],
  tree: ['#6fac83', '#146055'],
  leaf: ['#98c778', '#277361'],
  lightLeaf: ['#b7d883', '#378572'],
  wood: ['#887465', '#193748'],
  shadow: ['#506479', '#020b1b'],
  roof: ['#fbfcf8', '#557088'],
  urban: ['#e4eae9', '#445671'],
  urbanGlass: ['#b3c4ce', '#29405a'],
  glass: ['#569cb6', '#2489ab'],
  panes: ['#85b6c9', '#65d8e4'],
  trim: ['#afc5cd', '#344761'],
  warm: ['#ffb546', '#ffce76'],
  red: ['#f05542', '#ff735e'],
  greenRoof: ['#569275', '#30947d'],
  blueRoof: ['#528fc2', '#4688ce'],
  court: ['#85ba80', '#2b6c59'],
  track: ['#d9896b', '#8f574e'],
  trackLine: ['#ffe0b9', '#dfab83'],
  panel: ['#1f5086', '#224677'],
  cell: ['#6bb4da', '#5180b7'],
  military: ['#25936a', '#51e6b2'],
  hospital: ['#e65a45', '#ff9883'],
  high_school: ['#397cc6', '#7fbaff'],
  energy: ['#e38a1a', '#ffc054'],
} as const
export type Paint = keyof typeof paints

// 캠퍼스는 실제 색에 가까운 지붕과 녹지, 네온은 청색 외벽과 차가운 지면을 사용한다.
const neon: Partial<Record<Paint, readonly [string, string]>> = {
  ground: ['#aebed4', '#0a1024'], road: ['#667e9b', '#141d39'],
  stripe: ['#a4c2df', '#526099'], curb: ['#89a7c8', '#243263'],
  lot: ['#abbcd5', '#172247'], water: ['#447ba7', '#080e24'],
  wave: ['#82cbea', '#27508b'], lawn: ['#80abae', '#152c4c'],
  leaf: ['#468987', '#1a4466'], tree: ['#336573', '#112b4f'],
  lightLeaf: ['#6199a3', '#23547a'], park: ['#609c9f', '#102240'],
  urban: ['#91a6c5', '#212b4b'], urbanGlass: ['#6f8aa6', '#121a34'],
  roof: ['#c6d9f3', '#526ba2'], blueRoof: ['#517fb5', '#294e99'],
  greenRoof: ['#4873a2', '#3a5988'], panel: ['#193765', '#0c1851'],
  cell: ['#4e9edf', '#3174bb'], trim: ['#718caf', '#293d72'],
  court: ['#467484', '#1f4064'], track: ['#af7882', '#392f57'],
  trackLine: ['#e0b19e', '#674b6a'], shadow: ['#1c3150', '#020518'],
}

export function tone(paint: Paint, theme: 'day' | 'night' | 'twilight', digital: boolean) {
  const [a, b] = (digital && neon[paint]) || paints[paint]
  if (theme !== 'twilight') return theme === 'day' ? a : b
  const rgb = [1,3,5].map(i => Math.round(
    parseInt(a.slice(i, i + 2), 16) * .5 + parseInt(b.slice(i, i + 2), 16) * .5,
  ))
  return 'rgb(' + rgb.join(',') + ')'
}
