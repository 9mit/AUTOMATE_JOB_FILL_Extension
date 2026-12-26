import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// CRC32 table
const table = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) {
    c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  }
  table[i] = c;
}

function crc32(buf) {
  let crc = 0 ^ (-1);
  for (let i = 0; i < buf.length; i++) {
    crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xFF];
  }
  return (crc ^ (-1)) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);

  const crcPayload = Buffer.concat([typeBuf, data]);
  const crc = crc32(crcPayload);

  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc >>> 0, 0);

  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgbaBuffer) {
  const scanlineLength = 1 + width * 4;
  const rawData = Buffer.alloc(scanlineLength * height);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * scanlineLength;
    rawData[rowOffset] = 0; // Filter None
    rgbaBuffer.copy(rawData, rowOffset + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(rawData);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

// Ray-casting point-in-polygon
function pointInPolygon(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = ((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

// Distance from point to line segment
function distToSegment(px, py, x1, y1, x2, y2) {
  const l2 = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1);
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
}

function distToPoly(px, py, poly) {
  let minD = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const d = distToSegment(px, py, poly[i][0], poly[i][1], poly[j][0], poly[j][1]);
    if (d < minD) minD = d;
  }
  return minD;
}

// High-fidelity icon rasterizer
function renderIcon(size) {
  const scale = size <= 16 ? 8 : (size <= 48 ? 4 : 3);
  const W = size * scale;
  const H = size * scale;

  // Bolt polygon coordinates in [0, 1]
  const bolt = [
    [0.55, 0.22],
    [0.36, 0.52],
    [0.50, 0.52],
    [0.42, 0.80],
    [0.68, 0.46],
    [0.54, 0.46],
    [0.62, 0.22]
  ];

  const highRes = new Float32Array(W * H * 4);

  const radius = 0.24; // Squircle corner radius
  const boxHalf = 0.45;

  for (let y = 0; y < H; y++) {
    const v = y / H;
    const dy = Math.max(Math.abs(v - 0.5) - (boxHalf - radius), 0);

    for (let x = 0; x < W; x++) {
      const u = x / W;
      const dx = Math.max(Math.abs(u - 0.5) - (boxHalf - radius), 0);
      const distSquircle = Math.sqrt(dx * dx + dy * dy) - radius;

      const idx = (y * W + x) * 4;

      if (distSquircle > 0.002) {
        // Outside squircle (transparent)
        continue;
      }

      // 1. Background gradient (Rich Teal to Midnight Slate)
      const gradT = (u * 0.7 + v * 0.9);
      let r = 13 + (7 - 13) * gradT;   // #0d9488 to #071920
      let g = 148 + (28 - 148) * gradT;
      let b = 136 + (36 - 136) * gradT;
      let a = 1.0;

      // Anti-aliased squircle boundary
      if (distSquircle > -0.015) {
        const edgeAlpha = Math.max(0, Math.min(1, (-distSquircle) / 0.015));
        a *= edgeAlpha;
      }

      // Subtle metallic top/left inner rim highlight
      if (distSquircle >= -0.035 && distSquircle <= -0.005) {
        const rimIntensity = Math.max(0, (1 - v * 1.2)) * 0.6;
        r = r * (1 - rimIntensity) + 45 * rimIntensity;
        g = g * (1 - rimIntensity) + 212 * rimIntensity;
        b = b * (1 - rimIntensity) + 191 * rimIntensity;
      }

      // 2. Application Document Sheet in background
      const docLeft = 0.24;
      const docRight = 0.76;
      const docTop = 0.20;
      const docBottom = 0.80;
      const docRadius = 0.05;

      const docDx = Math.max(Math.abs(u - (docLeft + docRight) / 2) - ((docRight - docLeft) / 2 - docRadius), 0);
      const docDy = Math.max(Math.abs(v - (docTop + docBottom) / 2) - ((docBottom - docTop) / 2 - docRadius), 0);
      const distDoc = Math.sqrt(docDx * docDx + docDy * docDy) - docRadius;

      // Folded corner check on top right
      const isFoldArea = (u > 0.62 && v < 0.34 && ((u - 0.62) + (0.34 - v) > 0.14));

      if (distDoc <= 0 && !isFoldArea) {
        // Frosted glass sheet layer
        const sheetAlpha = 0.24;
        r = r * (1 - sheetAlpha) + 248 * sheetAlpha;
        g = g * (1 - sheetAlpha) + 250 * sheetAlpha;
        b = b * (1 - sheetAlpha) + 252 * sheetAlpha;

        // Document border stroke
        if (distDoc >= -0.012) {
          const borderAlpha = 0.45;
          r = r * (1 - borderAlpha) + 255 * borderAlpha;
          g = g * (1 - borderAlpha) + 255 * borderAlpha;
          b = b * (1 - borderAlpha) + 255 * borderAlpha;
        }

        // Horizontal form question bars
        const isLine1 = v >= 0.32 && v <= 0.36 && u >= 0.30 && u <= 0.58;
        const isLine2 = v >= 0.43 && v <= 0.47 && u >= 0.30 && u <= 0.70;
        const isLine3 = v >= 0.54 && v <= 0.58 && u >= 0.30 && u <= 0.64;
        const isLine4 = v >= 0.65 && v <= 0.69 && u >= 0.30 && u <= 0.52;

        if (isLine1 || isLine2 || isLine3 || isLine4) {
          const lineAlpha = isLine1 ? 0.70 : 0.45;
          r = r * (1 - lineAlpha) + 255 * lineAlpha;
          g = g * (1 - lineAlpha) + 255 * lineAlpha;
          b = b * (1 - lineAlpha) + 255 * lineAlpha;
        }
      }

      // 3. Electric Fast-Autofill Lightning Bolt (foreground focal point)
      // Drop shadow behind bolt
      const inBoltShadow = pointInPolygon(u - 0.015, v - 0.02, bolt);
      if (inBoltShadow && distSquircle <= 0) {
        const shadowAlpha = 0.35;
        r *= (1 - shadowAlpha);
        g *= (1 - shadowAlpha);
        b *= (1 - shadowAlpha);
      }

      const inBolt = pointInPolygon(u, v, bolt);
      const distB = distToPoly(u, v, bolt);

      if (inBolt) {
        // Radiant gradient from bright emerald to electric cyan to white
        const boltT = (v - 0.22) / (0.80 - 0.22);
        const br = 255 - boltT * 180;
        const bg = 255;
        const bb = 255 - boltT * 50;

        r = br;
        g = bg;
        b = bb;
      } else if (distB < 0.035 && distSquircle <= 0) {
        // Glowing cyan outer aura around the bolt
        const auraAlpha = Math.max(0, 1 - distB / 0.035) * 0.45;
        r = r * (1 - auraAlpha) + 45 * auraAlpha;
        g = g * (1 - auraAlpha) + 212 * auraAlpha;
        b = b * (1 - auraAlpha) + 191 * auraAlpha;
      }

      highRes[idx] = r;
      highRes[idx + 1] = g;
      highRes[idx + 2] = b;
      highRes[idx + 3] = a;
    }
  }

  // Downsample from scale x scale to target size (box filter for perfect anti-aliasing)
  const outBuf = Buffer.alloc(size * size * 4);
  const factor = scale * scale;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let rSum = 0, gSum = 0, bSum = 0, aSum = 0;

      for (let sy = 0; sy < scale; sy++) {
        const hy = y * scale + sy;
        for (let sx = 0; sx < scale; sx++) {
          const hx = x * scale + sx;
          const hIdx = (hy * W + hx) * 4;

          rSum += highRes[hIdx];
          gSum += highRes[hIdx + 1];
          bSum += highRes[hIdx + 2];
          aSum += highRes[hIdx + 3];
        }
      }

      const oIdx = (y * size + x) * 4;
      outBuf[oIdx] = Math.round(rSum / factor);
      outBuf[oIdx + 1] = Math.round(gSum / factor);
      outBuf[oIdx + 2] = Math.round(bSum / factor);
      outBuf[oIdx + 3] = Math.round((aSum / factor) * 255);
    }
  }

  return encodePNG(size, size, outBuf);
}

// Generate icons
const publicIconsDir = path.resolve(__dirname, '../public/icons');
const distIconsDir = path.resolve(__dirname, '../dist/icons');

[publicIconsDir, distIconsDir].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

[16, 48, 128].forEach((size) => {
  const pngBuf = renderIcon(size);
  const pPath = path.join(publicIconsDir, `icon${size}.png`);
  fs.writeFileSync(pPath, pngBuf);
  console.log(`Generated ${pPath} (${pngBuf.length} bytes)`);

  const dPath = path.join(distIconsDir, `icon${size}.png`);
  fs.writeFileSync(dPath, pngBuf);
  console.log(`Generated ${dPath} (${pngBuf.length} bytes)`);
});

console.log('[SUCCESS] All extension cover icons regenerated with high-fidelity anti-aliasing.');
