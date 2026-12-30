/* Генератор PNG-иконок приложения (без внешних зависимостей).
   Запуск:  node generate-icons.js
   Создаёт файлы в папке icons/. */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

/* ---------- CRC32 / PNG encoder ---------- */
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter byte
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

/* ---------- Рисование иконки ---------- */
function hex(c) {
  return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
}
const TOP = hex('#6366f1');
const BOT = hex('#4338ca');

function sdRoundRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  const ax = Math.max(qx, 0), ay = Math.max(qy, 0);
  return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - r;
}

// Нормализованные координаты u,v в [0,1] -> [r,g,b,a]
function sample(u, v) {
  // фон: скруглённый квадрат
  if (sdRoundRect(u, v, 0.5, 0.5, 0.5, 0.5, 0.235) > 0) return [0, 0, 0, 0];

  const t = v;
  let col = [
    TOP[0] + (BOT[0] - TOP[0]) * t,
    TOP[1] + (BOT[1] - TOP[1]) * t,
    TOP[2] + (BOT[2] - TOP[2]) * t
  ];

  // три столбика (рост)
  const bars = [
    { x: 0.30, top: 0.50 },
    { x: 0.50, top: 0.36 },
    { x: 0.70, top: 0.24 }
  ];
  const bw = 0.086, baseY = 0.74, r = 0.026;
  for (const b of bars) {
    const cy = (b.top + baseY) / 2;
    const hh = (baseY - b.top) / 2;
    if (sdRoundRect(u, v, b.x, cy, bw / 2, hh, r) <= 0) {
      col = [255, 255, 255];
      break;
    }
  }
  return [col[0], col[1], col[2], 255];
}

function render(size) {
  const ss = 3; // supersampling
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = (x + (sx + 0.5) / ss) / size;
          const v = (y + (sy + 0.5) / ss) / size;
          const c = sample(u, v);
          r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3];
        }
      }
      const n = ss * ss;
      const idx = (y * size + x) * 4;
      out[idx] = Math.round(r / (a || 1));
      out[idx + 1] = Math.round(g / (a || 1));
      out[idx + 2] = Math.round(b / (a || 1));
      out[idx + 3] = Math.round(a / n);
    }
  }
  return out;
}

/* ---------- Запись файлов ---------- */
const sizes = [120, 152, 167, 180, 192, 256, 512];
const dir = path.join(__dirname, 'icons');
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

for (const s of sizes) {
  const png = encodePNG(s, s, render(s));
  fs.writeFileSync(path.join(dir, 'icon-' + s + '.png'), png);
  console.log('Создано icons/icon-' + s + '.png');
}
console.log('Готово.');
