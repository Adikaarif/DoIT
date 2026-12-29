import * as oidc from 'openid-client'
import { and, eq, gt, isNull, lt } from 'drizzle-orm'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '../db/client'
import { googleFlows, owners } from '../db/schema'
import { cookieName, device, json, setCookie, signIn } from './session'
import { firstPasswordLink, hash, multiAccount, origin, ownerKey, profileNameSchema, secret } from './owner'
import { z } from 'zod'

export const googleReady = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
const callback = '/api/account/google'
const passwordStatePrefix = 'first-password.'
export function googleConfig() {
  const config = new oidc.Configuration(
    {
      issuer: 'https://accounts.google.com',
      authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
      token_endpoint: 'https://oauth2.googleapis.com/token',
      userinfo_endpoint: 'https://openidconnect.googleapis.com/v1/userinfo',
      jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
    },
    process.env.GOOGLE_CLIENT_ID!,
    { id_token_signed_response_alg: 'RS256' },
    oidc.ClientSecretPost(process.env.GOOGLE_CLIENT_SECRET!),
  )
  oidc.enableNonRepudiationChecks(config)
  return config
}

export async function beginGoogle(linkSession?: string, passwordSetup = false) {
  const state = (passwordSetup ? passwordStatePrefix : '') + oidc.randomState(),
    nonce = oidc.randomNonce(),
    verifier = oidc.randomPKCECodeVerifier()
  const key = secret()
  const url = oidc.buildAuthorizationUrl(googleConfig(), {
    redirect_uri: origin() + callback,
    scope: multiAccount() && !linkSession ? 'openid email profile' : 'openid email',
    response_type: 'code',
    state,
    nonce,
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  })
  await db.delete(googleFlows).where(lt(googleFlows.expires, new Date()))
  await db.insert(googleFlows).values({
    id: hash(key),
    origin: origin(),
    state,
    nonce,
    verifier,
    linkSession,
    expires: new Date(Date.now() + 300000),
  })
  const res = json({ url: url.href })
  setCookie(res, 'oidc', key, 300)
  return res
}

export async function finishGoogle(req: NextRequest, config = googleConfig()) {
  const key = req.cookies.get(cookieName('oidc'))?.value
  if (!key) throw Error('Sesi Google berakhir')
  const [flow] = await db
    .delete(googleFlows)
    .where(
      and(
        eq(googleFlows.id, hash(key)),
        eq(googleFlows.origin, origin()),
        gt(googleFlows.expires, new Date()),
      ),
    )
    .returning()
  if (!flow) throw Error('Sesi Google tidak berlaku')
  const url = new URL(callback + req.nextUrl.search, origin())
  const tokens = await oidc.authorizationCodeGrant(config, url, {
    expectedNonce: flow.nonce,
    expectedState: flow.state,
    pkceCodeVerifier: flow.verifier,
    idTokenExpected: true,
  })
  const claims = tokens.claims()
  const email = z.string().trim().toLowerCase().pipe(z.email().max(254)).safeParse(claims?.email)
  if (!claims?.sub || claims.email_verified !== true || !email.success)
    throw Error('Identitas Google belum terverifikasi')
  const res = NextResponse.redirect(origin() + (flow.linkSession ? '/#linked' : '/'), 303)
  res.headers.set('Cache-Control', 'no-store')
  setCookie(res, 'oidc', '', 0)
  if (flow.linkSession) {
    const current = await device(req)
    if (current?.id !== flow.linkSession) throw Error('Identitas tidak sesuai')
    const [owner] = await db.select().from(owners).where(eq(owners.id, current.ownerId))
    if (flow.state.startsWith(passwordStatePrefix)) {
      if (owner?.email !== email.data) throw Error('Identitas tidak sesuai')
      const link = await firstPasswordLink(owner.id, claims.sub)
      if (!link) throw Error('Kata sandi tidak dapat dibuat')
      res.headers.set('Location', link)
      return res
    }
    if (!owner?.passwordHash || owner.email !== email.data) throw Error('Identitas tidak sesuai')
    return signIn(req, res, owner.passwordHash, claims.sub, owner.id)
  }
  const subject = eq(owners.googleSub, claims.sub)
  const multi = multiAccount()
  const where = and(subject, multi ? undefined : ownerKey)
  let [owner] = await db.select().from(owners).where(where)
  if (multi && !owner?.displayName) {
    let name = profileNameSchema.safeParse(claims.name)
    if (!name.success) {
      config.timeout = 3
      const info = await oidc.fetchUserInfo(config, tokens.access_token, claims.sub).catch(() => null)
      name = profileNameSchema.safeParse(info?.name)
    }
    const displayName = name.success ? name.data : null
    if (!owner) {
      // An email match alone never links a Google identity to an existing account.
      await db.insert(owners).values({ email: email.data, googleSub: claims.sub, displayName }).onConflictDoNothing()
      ;[owner] = await db.select().from(owners).where(where)
    }
    if (owner && !owner.displayName && displayName) {
      await db.update(owners).set({ displayName }).where(and(subject, isNull(owners.displayName)))
    }
  }
  if (!owner || (!multi && !owner.passwordHash)) throw Error('Akses tidak diizinkan')
  return signIn(req, res, owner.passwordHash, undefined, owner.id, claims.sub)
}
