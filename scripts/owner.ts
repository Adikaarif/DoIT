import { createInterface } from 'node:readline/promises'
import { z } from 'zod'
import { pool } from '../db/client'
import { origin, resetLink } from '../lib/owner'

async function main() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw Error('Buka terminal pribadi yang interaktif.')
  const setup = process.argv[2] === 'setup'
  const terminal = createInterface({ input: process.stdin, output: process.stdout })
  try {
    console.log('DoIT · ' + origin())
    const email = z
      .email()
      .max(254)
      .safeParse((await terminal.question('Email pemilik yang sudah kamu verifikasi: ')).trim().toLowerCase())
    if (!email.success) throw Error('Email tidak valid.')
    const confirmed = await terminal.question(
      'Pastikan hanya kamu yang menguasai kotak masuk ini. Ketik YA untuk melanjutkan: ',
    )
    if (confirmed !== 'YA') return
    const link = await resetLink(email.data, setup)
    if (!link) throw Error('Email pemilik tidak ditemukan.')
    console.log('Buka tautan pribadi ini sebelum 15 menit. Jangan bagikan tautan.\n' + link)
  } finally {
    terminal.close()
  }
}
main()
  .catch((e) => {
    console.error(e.cause || e.code ? 'Periksa PostgreSQL dan migrasi R2.' : e.message)
    process.exitCode = 1
  })
  .finally(() => pool.end())
