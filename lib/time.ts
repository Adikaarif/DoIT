export const zone = 'Asia/Jakarta'
const dateParts = new Intl.DateTimeFormat('sv-SE', {
  timeZone: zone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
export function clock(now = Date.now()) {
  const [date, hhmm] = dateParts.format(now).split(' ')
  return { date, minute: minutes(hhmm) }
}
export const pad = (n: number) => String(n).padStart(2, '0')
export const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(-2))
export const time = (m: number) => pad(Math.floor(m / 60)) + ':' + pad(m % 60)
export const range = (t: { start: number; end: number }) => time(t.start) + ' – ' + time(t.end)
export const duration = (m: number) =>
  [Math.floor(m / 60) ? Math.floor(m / 60) + ' jam' : '', m % 60 ? (m % 60) + ' menit' : '']
    .filter(Boolean)
    .join(' ') || '0 menit'
export const localDay = (d: string) => new Date(d + 'T12:00:00Z')
export const add = (d: string, n: number) =>
  new Date(+localDay(d) + n * 86400000).toISOString().slice(0, 10)
export const weekday = (d: string) => (localDay(d).getUTCDay() + 6) % 7
export const days = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
export const display = (
  d: string,
  opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
) => localDay(d).toLocaleDateString('id-ID', { ...opts, timeZone: zone })
export const shortDate = (d: string) => display(d, { day: 'numeric', month: 'short', year: 'numeric' })
