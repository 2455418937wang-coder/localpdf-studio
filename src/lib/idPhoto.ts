export interface IdPhotoSizeSpec {
  id: string;
  label: string;
  mmLabel: string;
  widthPx: number; // exact 300 DPI pixel width
  heightPx: number; // exact 300 DPI pixel height
  printCols6Inch: number;
  printRows6Inch: number;
}

export const ID_PHOTO_SIZES: IdPhotoSizeSpec[] = [
  { id: '1inch', label: '标准 1 寸', mmLabel: '25×35mm', widthPx: 295, heightPx: 413, printCols6Inch: 4, printRows6Inch: 2 },
  { id: 's1inch', label: '小 1 寸', mmLabel: '22×32mm', widthPx: 260, heightPx: 378, printCols6Inch: 4, printRows6Inch: 3 },
  { id: 'l1inch', label: '大 1 寸', mmLabel: '33×48mm', widthPx: 390, heightPx: 567, printCols6Inch: 3, printRows6Inch: 2 },
  { id: '2inch', label: '标准 2 寸', mmLabel: '35×49mm', widthPx: 413, heightPx: 579, printCols6Inch: 2, printRows6Inch: 2 },
  { id: 's2inch', label: '小 2 寸 (护照)', mmLabel: '35×45mm', widthPx: 413, heightPx: 531, printCols6Inch: 2, printRows6Inch: 2 },
  { id: 'social', label: '社保 / 身份证', mmLabel: '26×32mm', widthPx: 358, heightPx: 441, printCols6Inch: 4, printRows6Inch: 2 },
];

export const ID_BG_PRESETS = [
  { id: 'blue', label: '证件蓝', hex: '#438EDB' },
  { id: 'deepblue', label: '政务深蓝', hex: '#1D4ED8' },
  { id: 'red', label: '证件红', hex: '#D92D20' },
  { id: 'pure-red', label: '纯正大红', hex: '#FF0000' },
  { id: 'white', label: '纯白底', hex: '#FFFFFF' },
  { id: 'gray', label: '浅灰商务', hex: '#E5E7EB' },
] as const;

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '').trim();
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) {
    return { r: 67, g: 142, b: 219 };
  }
  return {
    r: parseInt(expanded.slice(0, 2), 16),
    g: parseInt(expanded.slice(2, 4), 16),
    b: parseInt(expanded.slice(4, 6), 16),
  };
}

/**
 * Weighted perceptual RGB distance (0 to ~765).
 */
export function colorDistance(a: RgbColor, b: RgbColor): number {
  const rMean = (a.r + b.r) / 2;
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  const wr = 2 + rMean / 256;
  const wg = 4;
  const wb = 2 + (255 - rMean) / 256;
  return Math.sqrt(wr * dr * dr + wg * dg * dg + wb * db * db);
}

/**
 * Estimates dominant background color by averaging top border and upper-side border pixels.
 */
export function sampleBorderBackground(data: Uint8ClampedArray, width: number, height: number): RgbColor {
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;
  const step = Math.max(1, Math.floor(width / 40));

  for (let x = 0; x < width; x += step) {
    const idx = x * 4;
    rSum += data[idx];
    gSum += data[idx + 1];
    bSum += data[idx + 2];
    count += 1;
  }

  const sideMax = Math.floor(height * 0.45);
  const sideStep = Math.max(1, Math.floor(sideMax / 24));
  for (let y = 0; y < sideMax; y += sideStep) {
    const leftIdx = y * width * 4;
    const rightIdx = (y * width + (width - 1)) * 4;
    rSum += data[leftIdx] + data[rightIdx];
    gSum += data[leftIdx + 1] + data[rightIdx + 1];
    bSum += data[leftIdx + 2] + data[rightIdx + 2];
    count += 2;
  }

  if (count === 0) return { r: 255, g: 255, b: 255 };
  return {
    r: Math.round(rSum / count),
    g: Math.round(gSum / count),
    b: Math.round(bSum / count),
  };
}

export interface ReplaceBgOptions {
  targetColor: RgbColor;
  seedColor?: RgbColor;
  tolerance: number; // 15 to 160
  feather: number; // 0 to 60
  seedPoints?: Array<{ x: number; y: number }>;
}

/**
 * Edge-connected flood-fill background replacement with soft edge feathering.
 * Preserves interior pixels matching the background color (e.g. white shirt on white bg).
 */
export function replaceConnectedBackground(
  srcData: Uint8ClampedArray,
  width: number,
  height: number,
  options: ReplaceBgOptions,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(srcData);
  const totalPixels = width * height;
  if (totalPixels === 0) return out;

  const refColor = options.seedColor ?? sampleBorderBackground(srcData, width, height);
  const hardThreshold = Math.max(1, options.tolerance);
  const softThreshold = hardThreshold + Math.max(0, options.feather);

  // 0 = unvisited, 1 = background queue/visited, 2 = soft edge
  const mask = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const pushSeed = (x: number, y: number) => {
    const cx = Math.min(width - 1, Math.max(0, Math.round(x)));
    const cy = Math.min(height - 1, Math.max(0, Math.round(y)));
    const p = cy * width + cx;
    if (mask[p] !== 0) return;
    const i = p * 4;
    const dist = colorDistance({ r: srcData[i], g: srcData[i + 1], b: srcData[i + 2] }, refColor);
    if (dist <= softThreshold) {
      mask[p] = 1;
      queue[tail] = p;
      tail += 1;
    }
  };

  // Seed along top, left, and right borders (skip bottom edge where clothing touches border).
  for (let x = 0; x < width; x += 1) pushSeed(x, 0);
  for (let y = 0; y < height - 1; y += 1) {
    pushSeed(0, y);
    pushSeed(width - 1, y);
  }
  if (options.seedPoints) {
    for (const pt of options.seedPoints) {
      pushSeed(pt.x, pt.y);
    }
  }

  // BFS flood-fill using flat Int32Array queue (zero GC overhead).
  while (head < tail) {
    const p = queue[head];
    head += 1;
    const x = p % width;
    const y = (p - x) / width;

    const neighbors = [
      x > 0 ? p - 1 : -1,
      x < width - 1 ? p + 1 : -1,
      y > 0 ? p - width : -1,
      y < height - 1 ? p + width : -1,
    ];

    for (let k = 0; k < 4; k += 1) {
      const np = neighbors[k];
      if (np < 0 || mask[np] !== 0) continue;
      const ni = np * 4;
      const dist = colorDistance({ r: srcData[ni], g: srcData[ni + 1], b: srcData[ni + 2] }, refColor);
      if (dist <= hardThreshold) {
        mask[np] = 1;
        queue[tail] = np;
        tail += 1;
      } else if (dist <= softThreshold) {
        mask[np] = 2;
      }
    }
  }

  const { r: tr, g: tg, b: tb } = options.targetColor;
  const featherRange = Math.max(1, softThreshold - hardThreshold);

  for (let p = 0; p < totalPixels; p += 1) {
    const m = mask[p];
    if (m === 0) continue;
    const i = p * 4;
    if (m === 1) {
      out[i] = tr;
      out[i + 1] = tg;
      out[i + 2] = tb;
      out[i + 3] = 255;
    } else {
      const dist = colorDistance({ r: srcData[i], g: srcData[i + 1], b: srcData[i + 2] }, refColor);
      const t = Math.min(1, Math.max(0, (softThreshold - dist) / featherRange));
      const blend = t * 0.85;
      out[i] = Math.round(srcData[i] * (1 - blend) + tr * blend);
      out[i + 1] = Math.round(srcData[i + 1] * (1 - blend) + tg * blend);
      out[i + 2] = Math.round(srcData[i + 2] * (1 - blend) + tb * blend);
      out[i + 3] = 255;
    }
  }

  return out;
}

/**
 * Renders a 6-inch (102×152mm @ 300 DPI = 1795×1205px landscape) print sheet with crop marks.
 */
export function renderPrintSheetCanvas(
  singlePhotoCanvas: HTMLCanvasElement,
  spec: IdPhotoSizeSpec,
  paper: '6inch' | '5inch',
  addPreviewWatermark: boolean,
): HTMLCanvasElement {
  const sheetW = paper === '6inch' ? 1795 : 1500;
  const sheetH = paper === '6inch' ? 1205 : 1051;
  const canvas = document.createElement('canvas');
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法生成排版画布');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sheetW, sheetH);

  const cols = paper === '6inch' ? spec.printCols6Inch : Math.max(2, spec.printCols6Inch - 1);
  const rows = paper === '6inch' ? spec.printRows6Inch : Math.max(1, spec.printRows6Inch - (spec.printRows6Inch >= 3 ? 1 : 0));
  const gap = 36;
  const marginX = 56;
  const marginY = 56;

  const maxCellW = Math.floor((sheetW - marginX * 2 - gap * (cols - 1)) / cols);
  const maxCellH = Math.floor((sheetH - marginY * 2 - gap * (rows - 1)) / rows);
  const ratio = spec.widthPx / spec.heightPx;

  let drawW = Math.min(spec.widthPx, maxCellW);
  let drawH = Math.round(drawW / ratio);
  if (drawH > maxCellH) {
    drawH = maxCellH;
    drawW = Math.round(drawH * ratio);
  }

  const totalW = cols * drawW + (cols - 1) * gap;
  const totalH = rows * drawH + (rows - 1) * gap;
  const startX = Math.round((sheetW - totalW) / 2);
  const startY = Math.round((sheetH - totalH) / 2);

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x = startX + c * (drawW + gap);
      const y = startY + r * (drawH + gap);
      ctx.drawImage(singlePhotoCanvas, x, y, drawW, drawH);

      // Subtle dashed crop border
      ctx.save();
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(x, y, drawW, drawH);
      ctx.restore();
    }
  }

  ctx.save();
  ctx.fillStyle = '#94A3B8';
  ctx.font = '24px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `${spec.label} (${spec.mmLabel}) · ${paper === '6inch' ? '6寸相纸 102×152mm' : '5寸相纸 89×127mm'} · 共 ${cols * rows} 张 · LocalPDF & Image Studio`,
    sheetW / 2,
    sheetH - 22,
  );
  ctx.restore();

  if (addPreviewWatermark) {
    ctx.save();
    ctx.translate(sheetW / 2, sheetH / 2);
    ctx.rotate((-22 * Math.PI) / 180);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 54px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(255,255,255,0.68)';
    ctx.strokeText('预览样张 · 升级 Pro 导出无水印 300DPI 原图', 0, 0);
    ctx.fillStyle = 'rgba(15,23,42,0.52)';
    ctx.fillText('预览样张 · 升级 Pro 导出无水印 300DPI 原图', 0, 0);
    ctx.restore();
  }

  return canvas;
}
