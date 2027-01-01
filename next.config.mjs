import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The book page route reads this font from disk to draw the watermark.
  experimental: { outputFileTracingIncludes: { '/api/book/page/[page]': ['./assets/fonts/**'] } },
  // Each deploy gets its own id. The app compares it with the live one to know a newer version is ready.
  env: { NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA || 'dev' },
};

export default withNextIntl(nextConfig);
