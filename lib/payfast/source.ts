import 'server-only';
import { lookup } from 'node:dns/promises';
import { BlockList, isIPv4 } from 'node:net';

// The ranges PayFast publishes, plus whatever its hostnames resolve to today.
const RANGES: [string, number][] = [
  ['197.97.145.144', 28],
  ['41.74.179.192', 27],
  ['102.216.36.0', 28],
  ['102.216.36.128', 28],
  ['144.126.193.139', 32],
];
const HOSTS = ['www.payfast.co.za', 'sandbox.payfast.co.za', 'w1w.payfast.co.za', 'w2w.payfast.co.za'];

export async function isPayfastAddress(ip: string): Promise<boolean> {
  if (!isIPv4(ip)) return false;

  const published = new BlockList();
  for (const [network, prefix] of RANGES) published.addSubnet(network, prefix);
  if (published.check(ip)) return true;

  const resolved = await Promise.allSettled(HOSTS.map((host) => lookup(host, { all: true, family: 4 })));
  return resolved.some((r) => r.status === 'fulfilled' && r.value.some((a) => a.address === ip));
}
