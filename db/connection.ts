// Render's internal Postgres URL uses a private hostname and a self-signed certificate.
export function connectionUrl() {
  const raw = process.env.DATABASE_URL
  if (!raw) throw Error('DATABASE_URL belum diisi')
  if (process.env.RENDER !== 'true') return raw
  const url = new URL(raw)
  if (!/^dpg-[a-z0-9-]+$/.test(url.hostname)) throw Error('Gunakan alamat internal PostgreSQL Render')
  url.searchParams.set('sslmode', 'require')
  url.searchParams.set('uselibpqcompat', 'true')
  return url.href
}
