import zlib from "node:zlib";
import { nativeImage, NativeImage } from "electron";

// Pure-Node RGBA PNG encoder so tray icons have zero native build dependencies.
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const t = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePNG(width: number, height: number, rgba: Uint8Array): Buffer {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter: None
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * stride + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

type RGB = [number, number, number];

function levelColor(fraction: number | null, templateOnly: boolean): RGB {
  if (templateOnly) return [0, 0, 0];
  if (fraction === null) return [130, 140, 155];
  if (fraction < 0.1) return [245, 72, 66];
  if (fraction < 0.2) return [248, 154, 34];
  return [52, 185, 122];
}

export function buildTrayIcon(fraction: number | null, platform: NodeJS.Platform): NativeImage {
  const size = 36; // 18pt @2x Retina
  const rgba = new Uint8Array(size * size * 4);
  const useTemplate = platform === "darwin" && (fraction === null || fraction >= 0.2);
  const [r, g, b] = levelColor(fraction, useTemplate);

  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const outerR = 14.5;
  const innerR = 9.5;
  const fillFrac = fraction === null ? 1 : Math.max(0.05, Math.min(1, fraction));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      // Ring alpha (anti-aliased 1px border)
      const ringAlpha = Math.max(0, Math.min(1, outerR - dist + 0.5)) * Math.max(0, Math.min(1, dist - innerR + 0.5));
      if (ringAlpha <= 0) continue;

      // Angle starting at 12 o'clock clockwise [0, 1)
      let angle = Math.atan2(dx, -dy) / (2 * Math.PI);
      if (angle < 0) angle += 1;

      const active = angle <= fillFrac;
      const alpha = active ? ringAlpha : ringAlpha * 0.25;

      const idx = (y * size + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = Math.round(alpha * 255);
    }
  }

  const png = encodePNG(size, size, rgba);
  const img = nativeImage.createFromBuffer(png, { scaleFactor: 2.0 });
  if (useTemplate) img.setTemplateImage(true);
  return img;
}
