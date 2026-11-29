// Рисува иконата (синьо квадратче със снежинка) като PNG без външни библиотеки.
const zlib = require('zlib');

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function makeIconPng(size) {
  const S = size, c = S / 2, R = S * 0.36, rad = S * 0.22, stroke = S * 0.055;
  const segs = [];
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI) / 3 + Math.PI / 2;
    const ux = Math.cos(a), uy = Math.sin(a);
    segs.push([c - ux * R, c - uy * R, c + ux * R, c + uy * R]);
    for (const sgn of [1, -1]) {
      const bx = c + sgn * ux * R * 0.62, by = c + sgn * uy * R * 0.62;
      for (const side of [1, -1]) {
        const ba = a + (sgn > 0 ? 0 : Math.PI) + side * 0.75;
        segs.push([bx, by, bx + Math.cos(ba) * R * 0.32, by + Math.sin(ba) * R * 0.32]);
      }
    }
  }
  const raw = Buffer.alloc((S * 4 + 1) * S);
  const SS = 4; // свръхсемплиране за гладки ръбове
  for (let y = 0; y < S; y++) {
    raw[y * (S * 4 + 1)] = 0;
    for (let x = 0; x < S; x++) {
      let bgA = 0, fgA = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const px = x + (sx + 0.5) / SS, py = y + (sy + 0.5) / SS;
        // заоблен квадрат
        const qx = Math.max(Math.abs(px - c) - (c - rad - S * 0.03), 0);
        const qy = Math.max(Math.abs(py - c) - (c - rad - S * 0.03), 0);
        if (Math.hypot(qx, qy) <= rad) {
          bgA++;
          let d = 1e9;
          for (const s of segs) d = Math.min(d, segDist(px, py, ...s));
          if (d <= stroke) fgA++;
        }
      }
      const n = SS * SS, a = bgA / n, f = bgA ? fgA / bgA : 0;
      // фон: градиент от #4f6cf0 до #2b3fae
      const g = y / S;
      const br = 79 + (43 - 79) * g, bg = 108 + (63 - 108) * g, bb = 240 + (174 - 240) * g;
      const o = y * (S * 4 + 1) + 1 + x * 4;
      raw[o] = Math.round(br + (255 - br) * f);
      raw[o + 1] = Math.round(bg + (255 - bg) * f);
      raw[o + 2] = Math.round(bb + (255 - bb) * f);
      raw[o + 3] = Math.round(a * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

module.exports = { makeIconPng };
