export default {
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ['pg', 'web-push', 'argon2', 'nodemailer', 'openid-client'],
  outputFileTracingRoot: process.cwd(),
  async redirects() {
    const canonical = 'https://doit-planner.vercel.app'
    if (process.env.MULTI_ACCOUNT !== 'true' || process.env.PUBLIC_ORIGIN !== canonical) return []
    const oldHost = { type: 'host', value: 'doit-multi-test\\.vercel\\.app' }
    return ['/', '/tentang', '/privasi', '/ketentuan'].map((path) => ({
      source: path,
      has: [oldHost],
      destination: canonical + path,
      permanent: false,
    }))
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
        ],
      },
    ]
  },
}
