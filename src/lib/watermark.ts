export interface WatermarkOptions {
  text: string;
  fontSize: number; // px relative to 1000px base width
  angle: number; // degrees, e.g. -30
  opacity: number; // 0.05 to 0.85
  gapX: number; // px horizontal spacing
  gapY: number; // px vertical spacing
  color: string; // hex
  staggered: boolean;
  includeDate: boolean;
  dateText?: string;
}

export const DEFAULT_WATERMARK_OPTIONS: WatermarkOptions = {
  text: '仅供办理业务使用 他用无效',
  fontSize: 28,
  angle: -30,
  opacity: 0.28,
  gapX: 110,
  gapY: 90,
  color: '#0F172A',
  staggered: true,
  includeDate: true,
};

/**
 * Draws a diagonal tiled watermark grid onto any Canvas 2D context.
 * Works offline with native CJK system fonts — zero external font downloads required.
 */
export function drawTiledWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: WatermarkOptions,
): void {
  const baseText = options.text.trim();
  if (!baseText) return;

  const lines = baseText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (options.includeDate && options.dateText) {
    lines.push(options.dateText);
  }
  if (lines.length === 0) return;

  const scale = Math.max(0.45, width / 960);
  const fontSize = Math.max(10, Math.round(options.fontSize * scale));
  const lineHeight = Math.round(fontSize * 1.32);
  const gapX = Math.max(24, Math.round(options.gapX * scale));
  const gapY = Math.max(24, Math.round(options.gapY * scale));

  ctx.save();
  ctx.globalAlpha = Math.min(0.95, Math.max(0.03, options.opacity));
  ctx.fillStyle = options.color;
  ctx.font = `600 ${fontSize}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Inter", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let maxLineWidth = 0;
  for (const line of lines) {
    const measured = ctx.measureText(line).width;
    if (measured > maxLineWidth) maxLineWidth = measured;
  }

  const blockHeight = lines.length * lineHeight;
  const stepX = Math.max(80, maxLineWidth + gapX);
  const stepY = Math.max(60, blockHeight + gapY);

  // Rotate around canvas center and cover the full bounding diagonal.
  ctx.translate(width / 2, height / 2);
  ctx.rotate((options.angle * Math.PI) / 180);

  const diag = Math.hypot(width, height);
  const half = diag * 0.72;
  let rowIndex = 0;

  for (let y = -half; y <= half; y += stepY) {
    const offsetX = options.staggered && rowIndex % 2 === 1 ? stepX / 2 : 0;
    for (let x = -half - stepX; x <= half + stepX; x += stepX) {
      const topY = y - ((lines.length - 1) * lineHeight) / 2;
      lines.forEach((line, idx) => {
        ctx.fillText(line, x + offsetX, topY + idx * lineHeight);
      });
    }
    rowIndex += 1;
  }

  ctx.restore();
}

export async function renderWatermarkOverlayPng(
  width: number,
  height: number,
  options: WatermarkOptions,
): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(200, Math.round(width));
  canvas.height = Math.max(200, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法初始化画布渲染上下文');
  drawTiledWatermark(ctx, canvas.width, canvas.height, options);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('水印图层生成失败');
  return new Uint8Array(await blob.arrayBuffer());
}
