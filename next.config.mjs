export default {
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ['pg', 'web-push', 'argon2', 'nodemailer', 'openid-client'],
  outputFileTracingRoot: process.cwd(),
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
