import { BlockList, isIP } from 'node:net';

const local = new BlockList();
local.addSubnet('127.0.0.0', 8);
local.addSubnet('10.0.0.0', 8);
local.addSubnet('172.16.0.0', 12);
local.addSubnet('192.168.0.0', 16);
local.addAddress('::1', 'ipv6');
local.addSubnet('fc00::', 7, 'ipv6');

/**
 * Whether a host name (URL.hostname) stays on this machine or in the local network: localhost, private addresses, and
 * names without a dot, as the containers of a Docker network have. Only there may a secret travel without encryption.
 */
export function isLocalHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '');
  const version = isIP(host);
  if (version) return local.check(host, version === 6 ? 'ipv6' : 'ipv4');
  return host !== '' && (!host.includes('.') || host.endsWith('.localhost'));
}
