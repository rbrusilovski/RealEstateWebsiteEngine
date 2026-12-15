// --import hook: blocks network access to non-loopback hosts in tests and in spawned CLI processes.
// Loaded with `node --import ./test/setup/no-network.js` and via NODE_OPTIONS for child processes.
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import dns from 'node:dns';
import { syncBuiltinESMExports } from 'node:module';

const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export class NetworkBlockedError extends Error {
  constructor(what, host) {
    super(`Network access blocked in tests: ${what} to ${host}`);
    this.name = 'NetworkBlockedError';
    this.code = 'ERR_NETWORK_BLOCKED';
  }
}

function isLoopback(host) {
  if (host === undefined || host === null || host === '') return true; // Node defaults to localhost
  const h = String(host).toLowerCase();
  // J2-14: loopback addresses (127.0.0.0/8, ::1 and IPv4-mapped 127.x) for reverse lookups.
  return LOOPBACK.has(h) || /^(?:::ffff:)?127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h);
}

function hostFromRequestArgs(args) {
  const [a, b] = args;
  if (typeof a === 'string' || a instanceof URL) {
    const u = new URL(String(a));
    return u.hostname;
  }
  const opts = (a && typeof a === 'object') ? a : (b && typeof b === 'object' ? b : {});
  if (opts.socketPath) return 'localhost';
  return opts.hostname ?? opts.host ?? 'localhost';
}

function guardRequest(mod, name, label) {
  const orig = mod[name];
  mod[name] = function guarded(...args) {
    const host = hostFromRequestArgs(args);
    if (!isLoopback(host)) throw new NetworkBlockedError(label, host);
    return orig.apply(this, args);
  };
}

guardRequest(http, 'request', 'http.request');
guardRequest(http, 'get', 'http.get');
guardRequest(https, 'request', 'https.request');
guardRequest(https, 'get', 'https.get');

if (typeof globalThis.fetch === 'function') {
  const origFetch = globalThis.fetch;
  globalThis.fetch = function guardedFetch(input, init) {
    const url = typeof input === 'string' || input instanceof URL ? String(input) : input?.url;
    let host;
    try { host = new URL(url).hostname; } catch { host = String(url); }
    if (!isLoopback(host)) return Promise.reject(new NetworkBlockedError('fetch', host));
    return origFetch(input, init);
  };
}

function hostFromConnectArgs(args) {
  const [a, b] = args;
  if (Array.isArray(a)) return hostFromConnectArgs(a); // internal normalized form
  if (a && typeof a === 'object') {
    if (a.path) return 'localhost';
    return a.host ?? 'localhost';
  }
  if (typeof a === 'string' && Number.isNaN(Number(a))) return 'localhost'; // unix socket path
  return typeof b === 'string' ? b : 'localhost';
}

const origSocketConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function guardedConnect(...args) {
  const host = hostFromConnectArgs(args);
  if (!isLoopback(host)) throw new NetworkBlockedError('net.Socket#connect', host);
  return origSocketConnect.apply(this, args);
};
for (const name of ['connect', 'createConnection']) {
  const orig = net[name];
  net[name] = function guardedNet(...args) {
    const host = hostFromConnectArgs(args);
    if (!isLoopback(host)) throw new NetworkBlockedError(`net.${name}`, host);
    return orig.apply(this, args);
  };
}

const origTlsConnect = tls.connect;
tls.connect = function guardedTls(...args) {
  const host = hostFromConnectArgs(args);
  if (!isLoopback(host)) throw new NetworkBlockedError('tls.connect', host);
  return origTlsConnect.apply(this, args);
};

const origLookup = dns.lookup;
dns.lookup = function guardedLookup(hostname, ...rest) {
  if (!isLoopback(hostname)) throw new NetworkBlockedError('dns.lookup', hostname);
  return origLookup.call(this, hostname, ...rest);
};
const origPromisesLookup = dns.promises.lookup;
dns.promises.lookup = function guardedPromisesLookup(hostname, ...rest) {
  if (!isLoopback(hostname)) return Promise.reject(new NetworkBlockedError('dns.promises.lookup', hostname));
  return origPromisesLookup.call(this, hostname, ...rest);
};

// dns.resolve*, dns.promises.resolve* and the Resolver classes (J1-6): every resolve method that takes
// a host name is blocked for non-loopback names (sync throw for callback style, rejection for promises).
// J2-14: `reverse` (an address) is guarded the same way, on the modules and both Resolver prototypes.
// J3-4: a loopback name or address is not enough: the query goes to the resolver's DNS servers, so the
// call is allowed only when every one of those servers is a loopback address too (a loopback stub such
// as 127.0.0.53 may forward to the internet, but only for a non-loopback name, which stays blocked).

/** Host part of a `getServers()` entry: `1.2.3.4`, `1.2.3.4:53`, `::1`, `[::1]:53`. */
export function serverHost(server) {
  const s = String(server);
  if (s.startsWith('[')) return s.slice(1, s.indexOf(']'));
  const colons = s.split(':').length - 1;
  if (colons === 1) return s.slice(0, s.indexOf(':'));
  return s; // a bare IPv4 address or a bare IPv6 address
}

/** True when the list is non-empty and every server is a loopback address. */
export function allLoopbackServers(servers) {
  return Array.isArray(servers) && servers.length > 0 && servers.every((sv) => { const h = serverHost(sv); return h !== '' && isLoopback(h); });
}

const RESOLVE_RE = /^(?:resolve|reverse)/;
function guardResolvers(target, label, promise, servers) {
  for (const name of Object.getOwnPropertyNames(target)) {
    if (!RESOLVE_RE.test(name) || typeof target[name] !== 'function') continue;
    const orig = target[name];
    target[name] = function guardedResolve(hostname, ...rest) {
      let host = hostname;
      let ok = isLoopback(hostname);
      if (ok) {
        const list = servers(this);
        ok = allLoopbackServers(list);
        if (!ok) host = `${hostname} via DNS server ${list.find((sv) => !isLoopback(serverHost(sv))) ?? '(none)'}`;
      }
      if (!ok) {
        const err = new NetworkBlockedError(`${label}.${name}`, host);
        if (promise) return Promise.reject(err);
        throw err;
      }
      return orig.call(this, hostname, ...rest);
    };
  }
}
const origGetServers = dns.getServers.bind(dns);
const origPromisesGetServers = dns.promises.getServers.bind(dns.promises);
const instanceServers = (self) => (typeof self?.getServers === 'function' ? self.getServers() : []);
guardResolvers(dns, 'dns', false, () => origGetServers());
guardResolvers(dns.promises, 'dns.promises', true, () => origPromisesGetServers());
guardResolvers(dns.Resolver.prototype, 'dns.Resolver', false, instanceServers);
guardResolvers(dns.promises.Resolver.prototype, 'dns.promises.Resolver', true, instanceServers);

// J2-14: dns.lookupService and dns.promises.lookupService (address, port) for non-loopback addresses.
const origLookupService = dns.lookupService;
dns.lookupService = function guardedLookupService(address, ...rest) {
  if (!isLoopback(address)) throw new NetworkBlockedError('dns.lookupService', address);
  return origLookupService.call(this, address, ...rest);
};
const origPromisesLookupService = dns.promises.lookupService;
dns.promises.lookupService = function guardedPromisesLookupService(address, ...rest) {
  if (!isLoopback(address)) return Promise.reject(new NetworkBlockedError('dns.promises.lookupService', address));
  return origPromisesLookupService.call(this, address, ...rest);
};
syncBuiltinESMExports();

globalThis.__RE_ENGINE_NO_NETWORK__ = true;
