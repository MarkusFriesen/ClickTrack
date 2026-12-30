import assert from 'node:assert/strict';
import { channel } from 'node:diagnostics_channel';
import { test } from 'node:test';
import { isLoopback, peerAddress, watchPeers } from './peer';

/** The headers a route sees for a request from `address`. */
function arrive(address: string | undefined, sent: Record<string, string>): Headers {
  const request = { headers: { ...sent }, socket: { remoteAddress: address } };
  channel('http.server.request.start').publish({ request });
  return new Headers(request.headers);
}

test('without hub mode nobody counts as this computer', () => {
  assert.equal(isLoopback(new Headers({ host: 'localhost:3000', 'x-hub-peer': 'undefined 127.0.0.1' })), false);
});

test('this computer: by the connection and by the name in the address bar', () => {
  watchPeers();
  for (const address of ['127.0.0.1', '::1', '::ffff:127.0.0.1'])
    for (const host of ['localhost:3000', '127.0.0.1:3000', '[::1]:3000', 'LOCALHOST'])
      assert.equal(isLoopback(arrive(address, { host })), true, `${address} ${host}`);
  for (const host of ['evil.example:3000', 'localhost.evil.example', '192.168.2.5:3000', ''])
    assert.equal(isLoopback(arrive('127.0.0.1', { host })), false, host);
});

test('another device cannot pretend to be this computer', () => {
  const host = 'localhost:3000';
  const lan = '192.168.2.40';
  assert.equal(isLoopback(arrive(lan, { host })), false);
  assert.equal(isLoopback(arrive(lan, { host, 'x-forwarded-for': '127.0.0.1' })), false);
  const forged = arrive(lan, { host, 'x-hub-peer': 'guess 127.0.0.1' });
  assert.equal(isLoopback(forged), false);
  assert.equal(peerAddress(forged), lan);
  assert.equal(isLoopback(arrive(undefined, { host })), false);
  assert.equal(isLoopback(arrive('127.0.0.1', { host, 'x-nextjs-switchyard-connection': '1' })), false);
});
