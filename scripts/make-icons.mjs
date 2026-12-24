// Draws the app icons (no dependencies): a white enamel numeral plate "1" with the brass accent mark,
// on oak, above a brass rail. Run: node scripts/make-icons.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';

const OAK = [0x1c, 0x17, 0x12],
  ENAMEL = [0xef, 0xe9, 0xdc],
  BRASS = [0xc9, 0xa4, 0x5c],
  INK = [0x1c, 0x17, 0x12],
  DEEP = [0x8a, 0x6a, 0x2a];

const sdRoundRect = (x, y, cx, cy, hw, hh, r) => {
  const qx = Math.abs(x - cx) - hw + r,
    qy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
const sdSegment = (x, y, ax, ay, bx, by, w) => {
  const px = x - ax,
    py = y - ay,
    dx = bx - ax,
    dy = by - ay;
  const h = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - dx * h, py - dy * h) - w / 2;
};

/** A square icon: the mark at `scale` of the icon size, on oak. */
const draw = (size, scale) => drawMark(size, size, size / 512, scale);

/** An oak picture of w x h pixels with the mark centred; the mark's 512-unit square is 512 * unit * scale pixels. */
function drawMark(w, h, unit, scale) {
  const px = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) px.set(OAK, i * 3);
  const s = (v) => v * unit * scale;
  const cx = w / 2,
    cy = h / 2;
  const layers = [
    // plate
    { col: ENAMEL, d: (x, y) => sdRoundRect(x, y, cx, cy - s(14), s(150), s(178), s(18)) },
    // numeral 1: stem, flag, foot
    // the stem starts at the flag's end, so the flag's round cap (same width as the stem) is the rounded top of the 1
    // (keep in step with the SVG mark in src/components/app/Splash.tsx)
    { col: INK, d: (x, y) => sdRoundRect(x, y, cx + s(10), cy + s(3), s(26), s(105), s(3)) },
    { col: INK, d: (x, y) => sdSegment(x, y, cx - s(62), cy - s(80), cx + s(10), cy - s(102), s(52)) },
    { col: INK, d: (x, y) => sdRoundRect(x, y, cx + s(4), cy + s(108), s(78), s(18), s(3)) },
    // accent mark ">"
    {
      col: DEEP,
      d: (x, y) =>
        Math.min(
          sdSegment(x, y, cx - s(122), cy - s(170), cx - s(94), cy - s(152), s(14)),
          sdSegment(x, y, cx - s(94), cy - s(152), cx - s(122), cy - s(134), s(14)),
        ),
    },
    // brass rail
    { col: BRASS, d: (x, y) => sdRoundRect(x, y, cx, cy + s(196), s(190), s(9), s(2)) },
  ];
  // only the pixels near the mark need drawing; everything else stays oak
  const reach = s(220);
  const x0 = Math.max(0, Math.floor(cx - reach)),
    x1 = Math.min(w, Math.ceil(cx + reach));
  const y0 = Math.max(0, Math.floor(cy - reach)),
    y1 = Math.min(h, Math.ceil(cy + reach));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      let col = OAK;
      for (const l of layers) {
        const a = Math.max(0, Math.min(1, 0.5 - l.d(x + 0.5, y + 0.5)));
        if (a > 0) col = col.map((v, i) => v + (l.col[i] - v) * a);
      }
      const o = (y * w + x) * 3;
      px[o] = col[0];
      px[o + 1] = col[1];
      px[o + 2] = col[2];
    }
  }
  return png(w, h, px, ORIGIN);
}

// provenance note kept in every image (PNG tEXt chunk)
const ORIGIN =
  "Origin: drawn procedurally by scripts/make-icons.mjs (no image model). White enamel numeral plate '1' with brass accent mark on oak #1c1712 above a brass rail.";

function png(w, h, rgb, text) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    ...(text ? [chunk('tEXt', Buffer.from(`impeccable:prompt\0${text}`, 'latin1'))] : []),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = new URL('../public/', import.meta.url);
fs.writeFileSync(new URL('icon-192.png', out), draw(192, 1));
fs.writeFileSync(new URL('icon-512.png', out), draw(512, 1));
fs.writeFileSync(new URL('icon-maskable-512.png', out), draw(512, 0.78));
fs.writeFileSync(new URL('apple-touch-icon.png', out), draw(180, 0.9));
fs.writeFileSync(new URL('../src/app/icon.png', import.meta.url), draw(64, 1));
console.log('icons written');

// iOS launch images (apple-touch-startup-image): the app's oak with the mark in the middle, the same size as the
// first paint of the page (src/components/app/Splash.tsx), so launch image, page and app follow seamlessly.
const { markSize, screens } = JSON.parse(
  fs.readFileSync(new URL('../src/lib/startup-images.json', import.meta.url), 'utf8'),
);
const splash = new URL('splash/', out);
fs.rmSync(splash, { recursive: true, force: true });
fs.mkdirSync(splash, { recursive: true });
let n = 0;
for (const { w, h, dpr, landscape } of screens) {
  const sizes = landscape
    ? [
        [w, h],
        [h, w],
      ]
    : [[w, h]];
  for (const [cw, ch] of sizes) {
    fs.writeFileSync(
      new URL(`apple-splash-${cw * dpr}x${ch * dpr}.png`, splash),
      drawMark(cw * dpr, ch * dpr, (markSize * dpr) / 512, 1),
    );
    n++;
  }
}
console.log(`${n} launch images written to public/splash`);
