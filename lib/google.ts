import * as oidc from 'openid-client'
import { and, eq, gt, lt } from 'drizzle-orm'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '../db/client'
import { googleFlows, owners } from '../db/schema'
import { cookieName, device, json, setCookie, signIn } from './session'
import { hash, origin, ownerKey, secret } from './owner'

export const googleReady = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
const callback = '/api/account/google'
export function googleConfig() {
  const config = new oidc.Configuration(
    {
      issuer: 'https://accounts.google.com',
      authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
      token_endpoint: 'https://oauth2.googleapis.com/token',
      jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
    },
    process.env.GOOGLE_CLIENT_ID!,
    { id_token_signed_response_alg: 'RS256' },
    oidc.ClientSecretPost(process.env.GOOGLE_CLIENT_SECRET!),
  )
  oidc.enableNonRepudiationChecks(config)
  return config
}

export async function beginGoogle(linkSession?: string) {
  const state = oidc.randomState(),
    nonce = oidc.randomNonce(),
    verifier = oidc.randomPKCECodeVerifier()
  const key = secret()
  const url = oidc.buildAuthorizationUrl(googleConfig(), {
    redirect_uri: origin() + callback,
    scope: 'openid email',
    response_type: 'code',
    state,
    nonce,
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  })
  await db.delete(googleFlows).where(lt(googleFlows.expires, new Date()))
  await db
    .insert(googleFlows)
    .values({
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
  const [owner] = await db.select().from(owners).where(ownerKey)
  if (!owner?.passwordHash) throw Error('Akun belum tersedia')
  const url = new URL(callback + req.nextUrl.search, origin())
  const tokens = await oidc.authorizationCodeGrant(config, url, {
    expectedNonce: flow.nonce,
    expectedState: flow.state,
    pkceCodeVerifier: flow.verifier,
    idTokenExpected: true,
  })
  const claims = tokens.claims()
  if (!claims?.sub || claims.email_verified !== true) throw Error('Identitas Google belum terverifikasi')
  if (flow.linkSession) {
    const current = await device(req)
    if (
      current?.id !== flow.linkSession ||
      typeof claims.email !== 'string' ||
      claims.email.toLowerCase() !== owner.email
    )
      throw Error('Identitas tidak sesuai')
  } else if (owner.googleSub !== claims.sub) throw Error('Akses tidak diizinkan')
  const res = NextResponse.redirect(origin() + (flow.linkSession ? '/#linked' : '/'), 303)
  res.headers.set('Cache-Control', 'no-store')
  setCookie(res, 'oidc', '', 0)
  return signIn(req, res, owner.passwordHash, flow.linkSession ? claims.sub : undefined)
}
