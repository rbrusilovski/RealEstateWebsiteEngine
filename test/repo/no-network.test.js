import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import dns from 'node:dns';

const blocked = (fn) => assert.throws(fn, { code: 'ERR_NETWORK_BLOCKED' });

test('setup hook is active', () => {
  assert.equal(globalThis.__RE_ENGINE_NO_NETWORK__, true);
});

test('fetch to a non-loopback host is rejected', async () => {
  await assert.rejects(fetch('https://example.com/'), { code: 'ERR_NETWORK_BLOCKED' });
  await assert.rejects(fetch(new URL('http://registry.npmjs.org/')), { code: 'ERR_NETWORK_BLOCKED' });
});

test('http(s).request and get to a non-loopback host throw', () => {
  blocked(() => http.request('http://example.com/'));
  blocked(() => http.get({ host: 'example.com', path: '/' }));
  blocked(() => https.request({ hostname: 'example.com' }));
  blocked(() => https.get(new URL('https://example.com/')));
});

test('net, tls and dns to a non-loopback host throw', async () => {
  blocked(() => net.connect(443, 'example.com'));
  blocked(() => net.createConnection({ host: 'example.com', port: 80 }));
  blocked(() => new net.Socket().connect(80, 'example.com'));
  blocked(() => tls.connect({ host: 'example.com', port: 443 }));
  blocked(() => dns.lookup('example.com', () => {}));
  await assert.rejects(dns.promises.lookup('example.com'), { code: 'ERR_NETWORK_BLOCKED' });
});

test('loopback is allowed', async () => {
  const server = http.createServer((req, res) => res.end('ok'));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(await res.text(), 'ok');
    const body = await new Promise((resolve, reject) => {
      http.get({ host: 'localhost', port, path: '/' }, (r) => {
        let d = ''; r.on('data', (c) => { d += c; }); r.on('end', () => resolve(d));
      }).on('error', reject);
    });
    assert.equal(body, 'ok');
    const addr = await dns.promises.lookup('localhost');
    assert.ok(addr.address);
  } finally {
    server.close();
  }
});

test('J1-6: dns.resolve*, dns.promises.resolve* and Resolver methods are blocked for non-loopback names', async () => {
  blocked(() => dns.resolve4('example.test', () => {}));
  blocked(() => dns.resolve('example.test', 'A', () => {}));
  blocked(() => dns.resolveTxt('example.test', () => {}));
  await assert.rejects(dns.promises.resolve('example.test'), { code: 'ERR_NETWORK_BLOCKED' });
  await assert.rejects(dns.promises.resolve4('example.test'), { code: 'ERR_NETWORK_BLOCKED' });
  blocked(() => new dns.Resolver().resolve4('example.test', () => {}));
  await assert.rejects(new dns.promises.Resolver().resolveMx('example.test'), { code: 'ERR_NETWORK_BLOCKED' });
  const named = await import('node:dns');
  blocked(() => named.resolve6('example.test', () => {}));
});

test('J1-6: a loopback name still reaches the resolver (not blocked)', async () => {
  // Point a private resolver at a closed loopback port so nothing leaves the machine.
  const r = new dns.promises.Resolver({ timeout: 200, tries: 1 });
  r.setServers(['127.0.0.1:9']);
  const err = await r.resolve4('localhost').then(() => null, (e) => e);
  assert.notEqual(err?.code, 'ERR_NETWORK_BLOCKED');
});

test('J2-14: reverse lookups and lookupService are blocked for non-loopback addresses', async () => {
  blocked(() => dns.reverse('192.0.2.1', () => {}));
  await assert.rejects(dns.promises.reverse('192.0.2.1'), { code: 'ERR_NETWORK_BLOCKED' });
  blocked(() => new dns.Resolver().reverse('192.0.2.1', () => {}));
  await assert.rejects(new dns.promises.Resolver().reverse('192.0.2.1'), { code: 'ERR_NETWORK_BLOCKED' });
  blocked(() => dns.lookupService('192.0.2.1', 80, () => {}));
  await assert.rejects(dns.promises.lookupService('192.0.2.1', 80), { code: 'ERR_NETWORK_BLOCKED' });
  const named = await import('node:dns');
  blocked(() => named.reverse('192.0.2.1', () => {}));
  blocked(() => named.lookupService('192.0.2.1', 80, () => {}));
});

test('J2-14: a loopback address still reaches the resolver for reverse lookups', async () => {
  const r = new dns.promises.Resolver({ timeout: 200, tries: 1 });
  r.setServers(['127.0.0.1:9']);
  const err = await r.reverse('127.0.0.1').then(() => null, (e) => e);
  assert.notEqual(err?.code, 'ERR_NETWORK_BLOCKED');
  const cb = new dns.Resolver({ timeout: 200, tries: 1 });
  cb.setServers(['127.0.0.1:9']);
  const err2 = await new Promise((resolve) => { cb.reverse('127.0.0.1', (e) => resolve(e)); });
  assert.notEqual(err2?.code, 'ERR_NETWORK_BLOCKED');
  assert.doesNotThrow(() => dns.lookupService('127.0.0.1', 80, () => {}));
});
