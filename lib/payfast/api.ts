import 'server-only';
import type { PayfastConfig } from './config';
import { apiSignature } from './signature';

/** PayFast wants South African time with its offset, to the second. */
function payfastTimestamp(now: Date): string {
  return new Date(now.getTime() + 2 * 3600_000).toISOString().slice(0, 19) + '+02:00';
}

/** A signed call to PayFast's subscriptions API about one subscription. */
export async function callSubscription(config: PayfastConfig, token: string, action: 'fetch' | 'cancel') {
  const headers = {
    'merchant-id': config.merchantId,
    version: 'v1',
    timestamp: payfastTimestamp(new Date()),
  };
  const response = await fetch(
    // Only the sandbox is supported (see payfastConfig), hence testing=true.
    `https://api.payfast.co.za/subscriptions/${encodeURIComponent(token)}/${action}?testing=true`,
    {
      method: action === 'fetch' ? 'GET' : 'PUT',
      headers: { ...headers, signature: apiSignature(headers, config.passphrase) },
      cache: 'no-store',
    }
  );
  const result = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, data: result?.data ?? null };
}

/** True once PayFast itself lists the subscription as cancelled. Its notice can run slightly ahead. */
export async function isCancelledAtPayfast(config: PayfastConfig, token: string, waitMs = 1500): Promise<boolean> {
  for (let attempt = 1; ; attempt++) {
    const { data } = await callSubscription(config, token, 'fetch');
    if (data?.response?.status_text === 'CANCELLED') return true;
    if (attempt === 3) return false;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
}
