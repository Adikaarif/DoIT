import { useState } from 'react'
import { Download, FileJson, Table2 } from 'lucide-react'
import { bounds } from '@/lib/report'
import { validPeriod } from '@/lib/export'
import { Modal } from './editor'

export function ExportPanel({ date, close }: { date: string; close: () => void }) {
  const [format, choose] = useState<'csv' | 'json'>('csv')
  const [period, setPeriod] = useState(() => bounds(date, 'month'))
  const [busy, wait] = useState(false)
  const [notice, say] = useState('')
  const { from, to } = period
  const valid = format === 'json' || validPeriod(from, to)
  async function download() {
    if (!valid || busy) return
    wait(true)
    say('')
    try {
      const query = new URLSearchParams(format === 'csv' ? { format, from, to } : { format })
      const response = await fetch('/api/export?' + query, { cache: 'no-store' })
      if (!response.ok) {
        say((await response.json()).error || 'Ekspor gagal. Coba lagi.')
        return
      }
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = url
      link.download =
        response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ||
        'DoIT.' + format
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
      say('Berkas siap. Periksa unduhan di perangkatmu.')
    } catch {
      say('Gagal mengunduh. Periksa koneksi dan coba lagi.')
    } finally {
      wait(false)
    }
  }
  return (
    <Modal title="Ekspor data" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void download()
        }}
      >
        <div className="segments">
          {(['csv', 'json'] as const).map((f) => (
            <button
              key={f}
              type="button"
              disabled={busy}
              aria-pressed={format === f}
              onClick={() => {
                choose(f)
                say('')
              }}
            >
              {f === 'csv' ? <Table2 /> : <FileJson />}
              {f.toUpperCase()}
            </button>
          ))}
        </div>
        {format === 'csv' ? (
          <>
            <div>
              <strong>Ringkasan per sesi</strong>
              <p>
                Bandingkan jadwal awal, jadwal terakhir, waktu aktual dan hasil di spreadsheet. Pilih hingga
                366 hari dalam WIB.
              </p>
            </div>
            {(['from', 'to'] as const).map((k) => (
              <label key={k}>
                {k === 'from' ? 'Dari tanggal' : 'Sampai tanggal'}
                <input
                  required
                  disabled={busy}
                  type="date"
                  value={period[k]}
                  onChange={(e) => {
                    setPeriod({ ...period, [k]: e.target.value })
                    say('')
                  }}
                />
              </label>
            ))}
            {!valid && <span role="alert">Periksa urutan tanggal dan batas 366 hari.</span>}
          </>
        ) : (
          <div>
            <strong>Seluruh data perencanaan</strong>
            <p>
              Termasuk tujuan, jam aktif, tugas, pola berulang, pengecualian, hasil, alasan, riwayat dan
              catatan latihan untuk semua tanggal.
            </p>
          </div>
        )}
        <button className="primary" disabled={!valid || busy}>
          <Download />
          {busy ? 'Menyiapkan berkas…' : 'Unduh ' + format.toUpperCase()}
        </button>
        {notice && <span role="status">{notice}</span>}
      </form>
      <p>Unduhan berisi data pribadi tanpa enkripsi. Simpan di tempat yang aman.</p>
    </Modal>
  )
}
