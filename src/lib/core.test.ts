import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  formatSavingsPercent,
  stripExtension,
} from './format';
import {
  colorDistance,
  hexToRgb,
  replaceConnectedBackground,
  sampleBorderBackground,
} from './idPhoto';
import {
  clearLicense,
  generateLicenseKey,
  isValidLicenseKey,
  loadSavedLicense,
  saveLicense,
} from './license';
import {
  createSamplePdf,
  describePagePaper,
  extractPdfPages,
  inspectPdf,
  mergePdfBuffers,
  normalizeRotation,
  parsePageRanges,
  reorderAndRotatePdf,
  splitPdfToSinglePages,
} from './pdfOps';

describe('format helpers', () => {
  it('formats byte sizes cleanly', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(1024 * 1024 * 2.5)).toBe('2.50 MB');
  });

  it('computes compression savings percentages', () => {
    expect(formatSavingsPercent(1000, 400)).toBe('-60.0%');
    expect(formatSavingsPercent(1000, 1200)).toBe('+20.0%');
    expect(formatSavingsPercent(0, 100)).toBe('0%');
  });

  it('strips file extensions safely', () => {
    expect(stripExtension('photo.final.png')).toBe('photo.final');
    expect(stripExtension('README')).toBe('README');
  });
});

describe('offline license validation', () => {
  it('validates generated keys and rejects tampered keys', () => {
    const key = generateLicenseKey('ORDER-2027-001');
    expect(key).toMatch(/^LPIS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(isValidLicenseKey(key)).toBe(true);
    expect(isValidLicenseKey(key.toLowerCase())).toBe(true);
    expect(isValidLicenseKey('LPIS-0000-0000-0000')).toBe(false);
    expect(isValidLicenseKey('INVALID-KEY')).toBe(false);
  });

  it('persists and clears valid license in localStorage', () => {
    clearLicense();
    expect(loadSavedLicense()).toBeNull();
    const key = generateLicenseKey('TEST-BUYER-42');
    expect(saveLicense('BAD-KEY')).toBe(false);
    expect(saveLicense(key)).toBe(true);
    expect(loadSavedLicense()).toBe(key);
    clearLicense();
    expect(loadSavedLicense()).toBeNull();
  });
});

describe('pdfOps pure frontend engine', () => {
  it('parses page ranges with deduplication and invalid token reporting', () => {
    expect(parsePageRanges('1-3, 2, 5, 4-4', 6)).toEqual({
      pages: [1, 2, 3, 5, 4],
      invalidTokens: [],
    });
    expect(parsePageRanges('0, 2, 99, abc', 5)).toEqual({
      pages: [2],
      invalidTokens: ['0', '99', 'abc'],
    });
  });

  it('normalizes rotation angles and detects A4 paper', () => {
    expect(normalizeRotation(-90)).toBe(270);
    expect(normalizeRotation(450)).toBe(90);
    expect(describePagePaper(595.28, 841.89)).toBe('A4');
    expect(describePagePaper(612, 792)).toBe('Letter');
  });

  it('merges, extracts, splits, reorders, and rotates PDF documents accurately', async () => {
    const sampleA = await createSamplePdf();
    const sampleB = await createSamplePdf();

    const infoA = await inspectPdf(sampleA);
    expect(infoA).toHaveLength(4);
    expect(infoA[0].baseRotation).toBe(0);

    const merged = await mergePdfBuffers([sampleA, sampleB]);
    expect((await inspectPdf(merged)).length).toBe(8);

    const extracted = await extractPdfPages(sampleA, [2, 4]);
    expect((await inspectPdf(extracted)).length).toBe(2);

    const singles = await splitPdfToSinglePages(sampleA, [1, 3]);
    expect(singles).toHaveLength(2);
    expect(singles[0].pageNumber).toBe(1);
    expect((await inspectPdf(singles[1].bytes)).length).toBe(1);

    const rotated = await reorderAndRotatePdf(sampleA, [
      { originalIndex: 3, rotateDelta: 90 },
      { originalIndex: 0, rotateDelta: -90 },
    ]);
    const rotatedInfo = await inspectPdf(rotated);
    expect(rotatedInfo).toHaveLength(2);
    expect(rotatedInfo[0].baseRotation).toBe(90);
    expect(rotatedInfo[1].baseRotation).toBe(270);
  });
});

describe('idPhoto edge-connected background replacement', () => {
  it('parses hex colors and computes perceptual distance', () => {
    expect(hexToRgb('#D92D20')).toEqual({ r: 217, g: 45, b: 32 });
    expect(hexToRgb('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(colorDistance({ r: 255, g: 255, b: 255 }, { r: 255, g: 255, b: 255 })).toBe(0);
    expect(colorDistance({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 })).toBeGreaterThan(500);
  });

  it('replaces connected outer white background while preserving isolated inner white shirt pixels', () => {
    // Construct a 7x7 RGBA image:
    // outer border = white (#FFFFFF), ring of dark jacket (#1E293B), center pixel (3,3) = white shirt (#FFFFFF)
    const width = 7;
    const height = 7;
    const data = new Uint8ClampedArray(width * height * 4);

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        const isRing = x >= 2 && x <= 4 && y >= 2 && y <= 4 && !(x === 3 && y === 3);
        if (isRing) {
          data[i] = 30;
          data[i + 1] = 41;
          data[i + 2] = 59;
        } else {
          data[i] = 255;
          data[i + 1] = 255;
          data[i + 2] = 255;
        }
        data[i + 3] = 255;
      }
    }

    const bg = sampleBorderBackground(data, width, height);
    expect(bg).toEqual({ r: 255, g: 255, b: 255 });

    const out = replaceConnectedBackground(data, width, height, {
      targetColor: hexToRgb('#438EDB'),
      tolerance: 40,
      feather: 10,
    });

    // Top-left corner (0,0) must become ID blue
    expect([out[0], out[1], out[2]]).toEqual([67, 142, 219]);
    // Dark jacket pixel (2,2) stays dark
    const jacketIdx = (2 * width + 2) * 4;
    expect([out[jacketIdx], out[jacketIdx + 1], out[jacketIdx + 2]]).toEqual([30, 41, 59]);
    // Center white shirt pixel (3,3) must stay white!
    const centerIdx = (3 * width + 3) * 4;
    expect([out[centerIdx], out[centerIdx + 1], out[centerIdx + 2]]).toEqual([255, 255, 255]);
  });
});
