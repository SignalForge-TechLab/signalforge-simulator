const paths = {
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
