#!/usr/bin/env node
// Writes the fixture PNGs: small solid-colour images, deterministic bytes (node:zlib only).
// Usage: node test/fixtures/tools/make-png.js   (writes into test/fixtures/clients/<client>/media for every
// client in CLIENT_IMAGES)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** Solid RGB PNG of width x height. */
export function makePng(width, height, [r, g, b]) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x += 1) { row[1 + x * 3] = r; row[2 + x * 3] = g; row[3 + x * 3] = b; }
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  const idat = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

export const FIXTURE_IMAGES = Object.freeze({
  'people/maren-okafor.png': [176, 122, 92],
  'listings/412-heron-way-1.png': [92, 140, 160],
  'listings/412-heron-way-2.png': [120, 160, 140],
  'listings/88-pelican-ct-1.png': [200, 180, 140],
  'neighborhoods/salt-cedar-flats-1.png': [110, 130, 90],
});

/** Every client fixture's images: client folder under test/fixtures/clients/ -> media path -> colour. */
export const CLIENT_IMAGES = Object.freeze({
  'harbor-solo-tx': FIXTURE_IMAGES,
  'cove-team-ca': Object.freeze({
    'people/lucia-rivera.png': [168, 120, 96],
    'people/theo-banerjee.png': [120, 104, 150],
  }),
  'palmetto-team-fl': Object.freeze({
    'people/inez-delgado.png': [150, 132, 88],
    'people/marcus-thorne.png': [96, 128, 120],
  }),
  'hudson-team-ny': Object.freeze({
    'people/nora-albright.png': [140, 110, 130],
    'people/desmond-pike.png': [100, 120, 160],
  }),
  'cascade-solo-wa': Object.freeze({
    'people/ingrid-solberg.png': [110, 140, 150],
  }),
  'willamette-solo-or': Object.freeze({
    'people/rowan-hale.png': [130, 150, 100],
  }),
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const clients = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'clients');
  for (const [client, images] of Object.entries(CLIENT_IMAGES)) {
    for (const [rel, rgb] of Object.entries(images)) {
      const out = path.join(clients, client, 'media', rel);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, makePng(64, 48, rgb));
      process.stdout.write(`wrote ${path.relative(process.cwd(), out)}\n`);
    }
  }
}
