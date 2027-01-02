const headers = [
  { key: 'x-frame-options', value: 'DENY' },
  { key: 'x-content-type-options', value: 'nosniff' },
  { key: 'referrer-policy', value: 'strict-origin-when-cross-origin' },
];
export default { poweredByHeader: false, serverExternalPackages: ['@sparticuz/chromium', 'puppeteer-core'], outputFileTracingIncludes: { '/api/**': ['./assets/fonts/**', './node_modules/@sparticuz/chromium/bin/**'] }, async headers() { return [{ source: '/:path*', headers }]; } };
