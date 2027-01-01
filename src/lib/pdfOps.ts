import { PDFDocument, degrees, rgb, StandardFonts } from 'pdf-lib';

export interface PdfPageInfo {
  index: number; // 0-based original page index
  pageNumber: number; // 1-based original page number
  width: number;
  height: number;
  baseRotation: number; // existing PDF rotation (0/90/180/270)
}

export interface PdfPageTransform {
  originalIndex: number;
  rotateDelta: number; // multiple of 90
}

export interface ParsedPageRangeResult {
  pages: number[]; // 1-based, deduplicated, sorted in input order
  invalidTokens: string[];
}

export function normalizeRotation(angle: number): number {
  const mod = ((Math.round(angle) % 360) + 360) % 360;
  return mod;
}

/**
 * Parse page range strings like "1-3, 5, 7-9" into 1-based page numbers.
 */
export function parsePageRanges(input: string, maxPages: number): ParsedPageRangeResult {
  const tokens = input
    .split(/[,，;\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const pages: number[] = [];
  const seen = new Set<number>();
  const invalidTokens: string[] = [];

  for (const token of tokens) {
    const singleMatch = /^(\d+)$/.exec(token);
    if (singleMatch) {
      const n = Number(singleMatch[1]);
      if (n >= 1 && n <= maxPages) {
        if (!seen.has(n)) {
          seen.add(n);
          pages.push(n);
        }
      } else {
        invalidTokens.push(token);
      }
      continue;
    }

    const rangeMatch = /^(\d+)-(\d+)$/.exec(token);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (start < 1 || end < 1 || start > maxPages || end > maxPages) {
        invalidTokens.push(token);
        continue;
      }
      const step = start <= end ? 1 : -1;
      for (let i = start; step > 0 ? i <= end : i >= end; i += step) {
        if (!seen.has(i)) {
          seen.add(i);
          pages.push(i);
        }
      }
      continue;
    }

    invalidTokens.push(token);
  }

  return { pages, invalidTokens };
}

export function describePagePaper(widthPt: number, heightPt: number): string {
  const minSide = Math.min(widthPt, heightPt);
  const maxSide = Math.max(widthPt, heightPt);
  if (Math.abs(minSide - 595) <= 8 && Math.abs(maxSide - 842) <= 8) return 'A4';
  if (Math.abs(minSide - 612) <= 8 && Math.abs(maxSide - 792) <= 8) return 'Letter';
  if (Math.abs(minSide - 420) <= 8 && Math.abs(maxSide - 595) <= 8) return 'A5';
  if (Math.abs(minSide - 842) <= 8 && Math.abs(maxSide - 1191) <= 8) return 'A3';
  return `${Math.round(widthPt)}×${Math.round(heightPt)}pt`;
}

export async function inspectPdf(bytes: ArrayBuffer | Uint8Array): Promise<PdfPageInfo[]> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
  return doc.getPages().map((page, index) => {
    const { width, height } = page.getSize();
    return {
      index,
      pageNumber: index + 1,
      width,
      height,
      baseRotation: normalizeRotation(page.getRotation().angle),
    };
  });
}

export async function mergePdfBuffers(buffers: Array<ArrayBuffer | Uint8Array>): Promise<Uint8Array> {
  if (buffers.length === 0) {
    throw new Error('请至少添加一个 PDF 文件');
  }
  const merged = await PDFDocument.create();
  for (const buf of buffers) {
    const src = await PDFDocument.load(buf);
    const copied = await merged.copyPages(src, src.getPageIndices());
    for (const page of copied) {
      merged.addPage(page);
    }
  }
  return merged.save();
}

export async function extractPdfPages(
  bytes: ArrayBuffer | Uint8Array,
  oneBasedPages: number[],
): Promise<Uint8Array> {
  if (oneBasedPages.length === 0) {
    throw new Error('请至少选择一页进行提取');
  }
  const src = await PDFDocument.load(bytes);
  const total = src.getPageCount();
  const validIndices = oneBasedPages.map((n) => n - 1).filter((idx) => idx >= 0 && idx < total);
  if (validIndices.length === 0) {
    throw new Error('所选页码超出文档范围');
  }
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, validIndices);
  for (const page of copied) {
    out.addPage(page);
  }
  return out.save();
}

export async function splitPdfToSinglePages(
  bytes: ArrayBuffer | Uint8Array,
  oneBasedPages?: number[],
): Promise<Array<{ pageNumber: number; bytes: Uint8Array }>> {
  const src = await PDFDocument.load(bytes);
  const total = src.getPageCount();
  const targets =
    oneBasedPages && oneBasedPages.length > 0
      ? oneBasedPages.filter((p) => p >= 1 && p <= total)
      : Array.from({ length: total }, (_, idx) => idx + 1);

  const outputs: Array<{ pageNumber: number; bytes: Uint8Array }> = [];
  for (const pageNumber of targets) {
    const single = await PDFDocument.create();
    const [copied] = await single.copyPages(src, [pageNumber - 1]);
    single.addPage(copied);
    outputs.push({ pageNumber, bytes: await single.save() });
  }
  return outputs;
}

export async function reorderAndRotatePdf(
  bytes: ArrayBuffer | Uint8Array,
  transforms: PdfPageTransform[],
): Promise<Uint8Array> {
  if (transforms.length === 0) {
    throw new Error('至少需要保留一页');
  }
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const indices = transforms.map((t) => t.originalIndex);
  const copied = await out.copyPages(src, indices);

  copied.forEach((page, i) => {
    const baseAngle = page.getRotation().angle;
    const nextAngle = normalizeRotation(baseAngle + transforms[i].rotateDelta);
    page.setRotation(degrees(nextAngle));
    out.addPage(page);
  });

  return out.save();
}

export async function applyWatermarkPngToPdf(
  bytes: ArrayBuffer | Uint8Array,
  watermarkPngBytes: Uint8Array,
): Promise<{ pdfBytes: Uint8Array; pageCount: number }> {
  const doc = await PDFDocument.load(bytes);
  const pngImage = await doc.embedPng(watermarkPngBytes);
  const pages = doc.getPages();

  for (const page of pages) {
    const { width, height } = page.getSize();
    page.drawImage(pngImage, {
      x: 0,
      y: 0,
      width,
      height,
      opacity: 1,
    });
  }

  return { pdfBytes: await doc.save(), pageCount: pages.length };
}

/**
 * Generates a crisp 4-page sample A4 PDF entirely locally for instant demo & verification.
 */
export async function createSamplePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);

  const pagesMeta = [
    { title: 'SAMPLE CONTRACT - PAGE 1', sub: 'Agreement Overview & Parties', accent: rgb(0.145, 0.388, 0.922) },
    { title: 'SAMPLE CONTRACT - PAGE 2', sub: 'Scope of Deliverables & Timeline', accent: rgb(0.02, 0.588, 0.412) },
    { title: 'SAMPLE CONTRACT - PAGE 3', sub: 'Confidentiality & Data Protection', accent: rgb(0.851, 0.467, 0.024) },
    { title: 'SAMPLE CONTRACT - PAGE 4', sub: 'Authorized Signatures (Demo Only)', accent: rgb(0.392, 0.455, 0.545) },
  ];

  pagesMeta.forEach((meta, idx) => {
    const page = doc.addPage([595.28, 841.89]); // A4
    const { width, height } = page.getSize();

    page.drawRectangle({
      x: 42,
      y: height - 130,
      width: width - 84,
      height: 82,
      color: meta.accent,
    });

    page.drawText(meta.title, {
      x: 64,
      y: height - 86,
      size: 20,
      font: fontBold,
      color: rgb(1, 1, 1),
    });

    page.drawText(meta.sub, {
      x: 64,
      y: height - 112,
      size: 12,
      font: fontRegular,
      color: rgb(0.95, 0.97, 1),
    });

    page.drawText('LocalPDF & Image Studio - Local Synthetic Sample Document', {
      x: 42,
      y: height - 175,
      size: 12,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });

    for (let line = 0; line < 14; line += 1) {
      const y = height - 220 - line * 36;
      page.drawRectangle({
        x: 42,
        y,
        width: line % 4 === 3 ? width - 220 : width - 84,
        height: 12,
        color: rgb(0.91, 0.93, 0.96),
      });
    }

    page.drawText(`Page ${idx + 1} / ${pagesMeta.length}  |  Generated locally in browser`, {
      x: 42,
      y: 44,
      size: 10,
      font: fontRegular,
      color: rgb(0.39, 0.45, 0.55),
    });
  });

  return doc.save();
}
