import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { createHash, randomBytes } from 'node:crypto'
import { NextRequest, type NextResponse } from 'next/server'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { drizzle } from 'drizzle-orm/node-postgres'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { customFetch } from 'openid-client'
import nodemailer from 'nodemailer'
import { withPostgres } from './test-postgres'
import { randomUUID } from 'node:crypto'
import { add, clock } from '../lib/time'
import { perform, type Input } from '../lib/planner'

const email = 'owner@example.test'
const password = randomBytes(24).toString('hex')
const host = 'dika.example.test'
const origin = 'https://' + host
const request = (cookie = '', body?: object, path = '/api/account') =>
  new NextRequest(origin + path, {
    headers: { host, cookie, origin, 'content-type': 'application/json' },
    method: body ? 'POST' : 'GET',
    body: body ? JSON.stringify(body) : undefined,
  })
function cookie(res: NextResponse, name = 'session') {
  const item = res.cookies.get('__Host-dika_' + name)
  assert.ok(item?.value && item.httpOnly && item.secure && item.sameSite === 'lax')
  return item.name + '=' + item.value
}
withPostgres(async (client, _root, restored, url) => {
  Object.assign(process.env, {
    DATABASE_URL: url,
    PUBLIC_ORIGIN: origin,
    GOOGLE_CLIENT_ID: 'test-client',
    GOOGLE_CLIENT_SECRET: 'test-secret',
    SMTP_HOST: '',
    MAIL_FROM: 'noreply@example.test',
  })
  const isolated = drizzle({ client })
  const apply = () => migrate(isolated, { migrationsFolder: 'drizzle' })
  const digest = async () => {
    const { rows } = await client.query('select id, version, latest, data::text from planners order by id')
    return createHash('sha256').update(JSON.stringify(rows)).digest('hex')
  }
  const before = restored ? await digest() : undefined
  await apply()
  await apply()
  if (restored) {
    assert.equal(
      (await client.query('select count(*) from devices where owner_id is not null')).rows[0].count,
      '0',
    )
    assert.equal((await client.query('select count(*) from owners')).rows[0].count, '0')
    assert.equal(await digest(), before)
    if (process.env.R1_PLANNER_DIGEST) assert.equal(before, process.env.R1_PLANNER_DIGEST)
    console.log('R2 archive · planner unchanged, no linked legacy sessions')
    return
  }
  const { pool } = await import('../db/client')
  try {
    const { GET, POST } = await import('../app/api/account/route')
    const planner = await import('../app/api/planner/route')
    const { resetLink, hash } = await import('../lib/owner')
    const { finishGoogle, googleConfig } = await import('../lib/google')
    const { sendRecovery } = await import('../lib/recovery')
    const post = (action: string, fields: object = {}, session = '') =>
      POST(request(session, { action, ...fields }))
    const read = (session: string) => planner.GET(request(session, undefined, '/api/planner'))
    const login = () => post('login', { email, password })
    const token = (link: string | undefined) => link!.split('#reset=')[1]
    const setPassword = (value: string) => post('reset', { password, token: value })
    await client.query("insert into devices(id,expires) values($1,now()+interval '1 day')", [hash('legacy')])
    assert.equal((await read('__Host-dika_session=legacy')).status, 401)
    assert.equal((await GET(request())).status, 401)
    assert.equal((await post('register')).status, 400)
    assert.equal((await post('link', { password })).status, 401)
    const setup = token(await resetLink(email, true))
    assert.equal((await setPassword(setup)).status, 200)
    await client.query(
      "insert into devices(id, owner_id, origin, expires) values($1, 1, 'http://127.0.0.1:3000', now()+interval '1 day'), ($2, 1, $3, now()-interval '1 minute')",
      [hash('local'), hash('expired'), origin],
    )
    assert.equal((await read('__Host-dika_session=local')).status, 401)
    assert.equal((await read('__Host-dika_session=expired')).status, 401)
    assert.equal((await setPassword(setup)).status, 400)
    await assert.rejects(resetLink('other@example.test', true))
    assert.equal((await post('login', { email: 'other@example.test', password })).status, 401)
    const csrf = request('', { action: 'login', email, password })
    csrf.headers.set('origin', 'https://other.example.test')
    assert.equal((await POST(csrf)).status, 403)
    const first = cookie(await login())
    const stranger = await post('forgot', { email: 'other@example.test' })
    assert.deepEqual(await stranger.json(), await (await post('forgot', { email })).json())
    const firstPlan = await (await read(first)).json()
    assert.ok(firstPlan.data)
    assert.equal(firstPlan.displayName, null)
    assert.equal((await post('profile-name', { displayName: 'Nama pemilik' })).status, 401)
    assert.equal((await post('profile-name', { displayName: ' Nama pemilik ' }, first)).status, 200)
    assert.equal((await (await read(first)).json()).displayName, 'Nama pemilik')
    console.log('S1 · private initialization, email login, legacy and origin checks OK')

    const keys = await generateKeyPair('RS256')
    const jwk = await exportJWK(keys.publicKey)
    async function google(
      sub: string,
      session = '',
      wrongNonce = false,
      identity = email,
      verified = true,
      passwordSetup = false,
      name?: string,
      userInfoName?: string,
    ) {
      const res = passwordSetup
        ? await post('google-password', {}, session)
        : session
          ? await post('link', { password }, session)
          : await post('google')
      const opts = new URL((await res.json()).url).searchParams
      assert.equal(opts.get('code_challenge_method'), 'S256')
      assert.equal(opts.get('scope'), process.env.MULTI_ACCOUNT === 'true' && !session ? 'openid email profile' : 'openid email')
      const config = googleConfig()
      config[customFetch] = async (url) => {
        if (String(url).endsWith('/certs')) return Response.json({ keys: [{ ...jwk, kid: 'test' }] })
        if (String(url).endsWith('/userinfo')) return Response.json({ sub, name: userInfoName })
        assert.equal(String(url), 'https://oauth2.googleapis.com/token')
        const id_token = await new SignJWT({
          email: identity,
          email_verified: verified,
          name,
          nonce: wrongNonce ? 'wrong' : opts.get('nonce'),
        })
          .setProtectedHeader({ alg: 'RS256', kid: 'test' })
          .setSubject(sub)
          .setIssuer('https://accounts.google.com')
          .setAudience('test-client')
          .setIssuedAt()
          .setExpirationTime('5m')
          .sign(keys.privateKey)
        return Response.json({ access_token: 'test', token_type: 'Bearer', id_token })
      }
      const req = request(
        [cookie(res, 'oidc'), session].join('; '),
        undefined,
        '/api/account/google?code=fixture&state=' + opts.get('state'),
      )
      const signed = await finishGoogle(req, config)
      await assert.rejects(finishGoogle(req, config))
      if (passwordSetup) return token(signed.headers.get('location') ?? undefined)
      return cookie(signed)
    }
    await assert.rejects(google('unlinked'))
    const linked = await google('owner-sub', first)
    assert.equal((await read(first)).status, 401)
    await assert.rejects(google('other-sub'))
    await assert.rejects(google('owner-sub', '', true))
    const other = await google('owner-sub')
    assert.deepEqual((await (await read(other)).json()).data, firstPlan.data)
    console.log('S1 · signed Google fixture, link, rotation, nonce, subject and replay OK')

    const info = await (await GET(request(linked))).json()
    assert.equal(info.sessions.length, 2)
    const id = info.sessions.find((s: { current: boolean }) => !s.current).id
    await client.query("update devices set subscription='{}' where session_id=$1", [id])
    assert.equal((await post('revoke', { id }, linked)).status, 200)
    assert.equal((await read(other)).status, 401)
    assert.equal((await read(linked)).status, 200)
    assert.equal((await client.query('select * from devices where subscription is not null')).rowCount, 0)
    const expired = token(await resetLink(email))
    await client.query("update owners set reset_expires=now()-interval '1 minute'")
    assert.equal((await setPassword(expired)).status, 400)
    const transport = nodemailer.createTransport({ jsonTransport: true })
    const capture = mock.method(transport, 'sendMail')
    mock.method(nodemailer, 'createTransport', () => transport)
    await sendRecovery('other@example.test')
    assert.equal(capture.mock.callCount(), 0)
    await sendRecovery(email)
    assert.equal(capture.mock.callCount(), 1)
    const letter = capture.mock.calls[0].arguments[0]
    assert.equal(letter.to, email)
    assert.ok(typeof letter.text === 'string')
    const reset = letter.text.match(/#reset=([\w-]+)/)?.[1]
    assert.ok(reset)
    const results = await Promise.all([setPassword(reset), setPassword(reset)])
    assert.deepEqual(results.map((x) => x.status).sort(), [200, 400])
    assert.equal((await read(linked)).status, 401)
    const signedIn = cookie(await login())
    assert.equal((await post('logout', {}, signedIn)).status, 200)
    assert.equal((await read(signedIn)).status, 401)
    for (let i = 0; i < 8; i++) await post('login', { email, password: 'invalid' })
    assert.equal((await login()).status, 429)
    console.log('S2 · revocation, expiry, simulated mailbox, atomic reset, logout, rate limit OK')

    assert.equal((await post('signup', { email: 'a@example.test', password, displayName: 'Ayu' })).status, 403)
    process.env.MULTI_ACCOUNT = 'true'
    const aMail = 'a@example.test'
    const bMail = 'b@example.test'
    assert.equal((await post('signup', { email: aMail, password })).status, 400)
    assert.equal((await post('signup', { email: aMail, password, displayName: '   ' })).status, 400)
    assert.equal((await post('signup', { email: aMail, password, displayName: ' Ayu N. ' })).status, 200)
    await post('signup', { email: aMail.toUpperCase(), password: password + 'duplicate', displayName: 'Nama lain' })
    assert.equal((await post('login', { email: aMail, password: password + 'duplicate' })).status, 401)
    const a = cookie(await post('login', { email: aMail, password }))
    await client.query("delete from auth_limits where action='google'")
    await assert.rejects(google('same-email', '', false, aMail))
    await assert.rejects(google('unverified', '', false, bMail, false))
    const b = await google('google-b', '', false, bMail, true, false, '  Bianca dari Google  ')
    const cMail = 'c@example.test'
    const c = await google('google-c', '', false, cMail)
    assert.equal((await (await read(c)).json()).displayName, null)
    const c2 = await google('google-c', '', false, cMail, true, false, undefined, 'Citra dari Google')
    assert.equal((await (await read(c2)).json()).displayName, 'Citra dari Google')
    const baseA = await (await read(a)).json()
    const baseB = await (await read(b)).json()
    assert.equal(baseA.displayName, 'Ayu N.')
    assert.equal(baseB.displayName, 'Bianca dari Google')
    assert.equal((await post('profile-name', { displayName: 'Bianca' })).status, 401)
    assert.equal((await post('profile-name', { displayName: 'Bianca', accountId: baseA.accountId }, b)).status, 200)
    const b2 = await google('google-b', '', false, bMail, true, false, 'Nama Google baru')
    assert.equal((await (await read(b2)).json()).displayName, 'Bianca')
    assert.equal((await (await read(a)).json()).displayName, 'Ayu N.')
    assert.notEqual(baseA.accountId, baseB.accountId)
    assert.equal(baseA.version, baseB.version)
    assert.deepEqual(baseA.data.items, [])
    const mismatchedRead = await (
      await planner.GET(
        request(b, undefined, '/api/planner?version=' + baseA.version + '&accountId=' + baseA.accountId),
      )
    ).json()
    assert.deepEqual(mismatchedRead.data, baseB.data)
    const write = (session: string, accountId: number, title: string) => {
      const input: Input = {
        kind: 'save',
        date: add(clock().date, 1),
        key: randomUUID(),
        value: { title, start: 540, end: 600, icon: 0, fixed: false },
      }
      const base = accountId === baseA.accountId ? baseA : baseB
      const preview = perform(base.data, input)
      assert.equal(preview.error, undefined)
      return planner.POST(
        request(
          session,
          {
            action: 'write',
            accountId,
            version: base.version,
            preview: JSON.stringify(preview.changes),
            input,
          },
          '/api/planner',
        ),
      )
    }
    assert.equal((await write(b, baseA.accountId, 'Wrong account')).status, 409)
    assert.equal((await write(a, baseA.accountId, 'Only A')).status, 200)
    assert.equal((await write(b, baseB.accountId, 'Only B')).status, 200)
    const exp = await import('../app/api/export/route')
    const getExport = async (session: string) =>
      (await exp.GET(request(session, undefined, '/api/export?format=json'))).text()
    assert.match(await getExport(a), /Only A/)
    assert.doesNotMatch(await getExport(a), /Only B|Wrong account/)
    assert.match(await getExport(b), /Only B/)
    assert.doesNotMatch(await getExport(b), /Only A|Wrong account/)
    const bSessions = (await (await GET(request(b))).json()).sessions
    const aSessions = (await (await GET(request(a))).json()).sessions
    assert.equal(aSessions.length, 1)
    assert.equal(bSessions.length, 2)
    assert.equal((await post('revoke', { id: bSessions[0].id }, a)).status, 200)
    assert.equal((await read(b)).status, 200)
    assert.equal((await read(b2)).status, 200)
    assert.equal((await setPassword(token(await resetLink(aMail)))).status, 200)
    assert.equal((await read(a)).status, 401)
    assert.equal((await read(b)).status, 200)
    assert.equal((await post('google-password')).status, 401)
    assert.equal((await (await GET(request(b))).json()).canCreatePassword, true)
    assert.equal((await post('signup', { email: bMail, password, displayName: 'Nama lain' })).status, 200)
    assert.equal((await post('login', { email: bMail, password })).status, 401)
    await assert.rejects(google('different-sub', b, false, bMail, true, true))
    const firstPassword = await google('google-b', b, false, bMail, true, true)
    assert.equal((await setPassword(firstPassword)).status, 200)
    assert.equal((await setPassword(firstPassword)).status, 400)
    assert.equal((await read(b)).status, 401)
    assert.equal((await read(b2)).status, 401)
    const bPasswordSession = cookie(await post('login', { email: bMail, password }))
    assert.equal((await post('google-password', {}, bPasswordSession)).status, 409)
    assert.equal((await (await read(bPasswordSession)).json()).accountId, baseB.accountId)
    assert.match(await getExport(bPasswordSession), /Only B/)
    assert.doesNotMatch(await getExport(bPasswordSession), /Only A/)
    assert.equal((await client.query('select count(*) from reminder_schedule')).rows[0].count, '0')
    console.log(
      'Multi-account · registration, Google identity, plan writes, exports, sessions and reset isolated',
    )
  } finally {
    mock.restoreAll()
    await pool.end()
  }
}).catch((e) => {
  console.error(e)
  process.exitCode = 1
})
