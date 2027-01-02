import 'server-only';

export const PLAN = 'learner_plus';
export const PRICE = '50.00';
/** One payment for a year, two months free. */
export const YEAR_PRICE = '500.00';

export interface PayfastConfig {
  merchantId: string;
  merchantKey: string;
  passphrase: string;
  processUrl: string;
  validateUrl: string;
}

/**
 * Null means Learner Plus is switched off: no card, no checkout, no webhook. That is the case
 * unless every variable is set, and always on the live site, because only PayFast's sandbox is
 * supported so far and sandbox money must never unlock anything for real learners.
 */
export function payfastConfig(): PayfastConfig | null {
  const {
    PAYFAST_MERCHANT_ID: merchantId,
    PAYFAST_MERCHANT_KEY: merchantKey,
    PAYFAST_PASSPHRASE: passphrase,
    PAYFAST_SANDBOX_URL: processUrl,
    VERCEL_ENV,
  } = process.env;

  if (VERCEL_ENV === 'production') return null;
  if (!merchantId || !merchantKey || !passphrase || !processUrl) return null;

  return {
    merchantId,
    merchantKey,
    passphrase,
    processUrl,
    validateUrl: new URL('/eng/query/validate', processUrl).toString(),
  };
}
