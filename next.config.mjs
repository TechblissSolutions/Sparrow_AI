const headers = [
  { key: 'x-frame-options', value: 'DENY' },
  { key: 'x-content-type-options', value: 'nosniff' },
  { key: 'referrer-policy', value: 'strict-origin-when-cross-origin' },
];
export default { poweredByHeader: false, outputFileTracingIncludes: { '/api/**': ['./assets/fonts/**'] }, async headers() { return [{ source: '/:path*', headers }]; } };
