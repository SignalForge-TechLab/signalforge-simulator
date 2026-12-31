const paths = {
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM12 14v3',
  check: 'M5 12l5 5 9-10',
  fold: 'M3 9h6V3m12 6h-6V3M3 15h6v6m12-6h-6v6M9 9 3 3m12 6 6-6m-12 12-6 6m12-6 6 6',
  reveal: 'M9 3H3v6m12-6h6v6M9 21H3v-6m12 6h6v-6M3 3l6 6M21 3l-6 6M3 21l6-6m12 6-6-6',
  frame: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  replay: 'M3 4v6h6M4 10a8.5 8.5 0 1 1 .5 5M10 9l5 3-5 3z',
  play: 'M7 4l13 8-13 8z',
  pause: 'M8 5v14M16 5v14',
  first: 'M5 5v14m14-14L9 12l10 7z',
  last: 'M19 5v14M5 5l10 7-10 7z',
  reset: 'M3 4v6h6M4 10a8 8 0 1 1 2 8',
  chart: 'M4 3v17h17M8 16v-5m5 5V6m5 10V9',
  flow: 'M4 6h12m-4-4 4 4-4 4M20 18H8l4-4m-4 4 4 4',
  leaf: 'M20 3c-4.2 3-9.8.8-14 5a7 7 0 0 0 10 10c4.5-4.5 3.5-11 4-15zM3 21l11-11',
  snow: 'M12 2v20M3.34 7l17.32 10M3.34 17l17.32-10M9 4l3 3 3-3M9 20l3-3 3 3M3.5 10.5l4.2-1.2L6.5 5M20.5 13.5l-4.2 1.2 1.2 4.3M6.5 19l1.2-4.3-4.2-1.2M17.5 5l-1.2 4.3 4.2 1.2',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM8 3v4m8-4v4M3 10h18M8 14h2m4 0h2m-8 3h2',
  order: 'M4 6h10M4 12h7M4 18h4M18 6v13m-4-4 4 4 4-4',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5 M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0',
  moon: 'M20.5 14.4A9 9 0 0 1 9.6 3.5a9 9 0 1 0 10.9 10.9Z',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  rotate: 'M20 10a8 8 0 1 0-1.6 7M20 4v6h-6',
  home: 'M12 2v4m0 12v4M2 12h4m12 0h4M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  info: 'M12 11v6 M12 7v.2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  layers: 'M12 3 2 8l10 5 10-5z M2 12l10 5 10-5 M2 16l10 5 10-5',
  close: 'M6 6l12 12M18 6 6 18',
  down: 'm5 9 7 7 7-7',
  versus: 'M3 8h18l-4-4m4 12H3l4 4',
  left: 'm14 5-7 7 7 7',
  right: 'm10 5 7 7-7 7',
  clock: 'M12 6v6l4 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  military: 'M12 2 3 6v5q1 7 9 11 8-4 9-11V6z M8 12l4-3 4 3 M9 15l3-2 3 2',
  hospital: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  high_school: 'm2 9 10-5 10 5-10 5z M6 11v6q6 5 12 0v-6M22 9v8',
  energy: 'M14 2 4 14h7l-1 8 10-12h-7z',
  pin: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
}
export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>
}
