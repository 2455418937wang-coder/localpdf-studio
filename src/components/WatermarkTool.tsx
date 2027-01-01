import React, { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Crown,
  Download,
  FileText,
  ImagePlus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FREE_LIMITS, WATERMARK_PRESETS } from '../lib/constants';
import { downloadBlob, downloadBytes, formatBytes, formatTimestamp, stripExtension } from '../lib/format';
import { applyWatermarkPngToPdf, createSamplePdf, inspectPdf } from '../lib/pdfOps';
import { createSampleIdCardBlob } from '../lib/samples';
import {
  DEFAULT_WATERMARK_OPTIONS,
  drawTiledWatermark,
  renderWatermarkOverlayPng,
  type WatermarkOptions,
} from '../lib/watermark';

interface ImageItem {
  id: string;
  name: string;
  size: number;
  url: string;
  width: number;
  height: number;
}

interface PdfTarget {
  name: string;
  bytes: Uint8Array;
  pageCount: number;
  firstPageWidth: number;
  firstPageHeight: number;
}

interface WatermarkToolProps {
  isPro: boolean;
  onRequirePro: (reason: string) => void;
}

const COLOR_SWATCHES = [
  { label: '深灰防伪', hex: '#0F172A' },
  { label: '警示红', hex: '#DC2626' },
  { label: '证件蓝', hex: '#1D4ED8' },
  { label: '浅白水印', hex: '#FFFFFF' },
];

export const WatermarkTool: React.FC<WatermarkToolProps> = ({ isPro, onRequirePro }) => {
  const [options, setOptions] = useState<WatermarkOptions>({
    ...DEFAULT_WATERMARK_OPTIONS,
    dateText: formatTimestamp(),
  });
  const [mode, setMode] = useState<'image' | 'pdf'>('image');
  const [images, setImages] = useState<ImageItem[]>([]);
  const [activeImageId, setActiveImageId] = useState<string | null>(null);
  const [pdfTarget, setPdfTarget] = useState<PdfTarget | null>(null);
  const [exportFormat, setExportFormat] = useState<'png' | 'jpeg'>('png');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imagesRef = useRef<ImageItem[]>([]);

  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  useEffect(() => {
    return () => {
      imagesRef.current.forEach((img) => URL.revokeObjectURL(img.url));
    };
  }, []);

  const activeImage = images.find((i) => i.id === activeImageId) ?? images[0] ?? null;

  const renderCanvasPreview = (img: HTMLImageElement, canvas: HTMLCanvasElement, opts: WatermarkOptions) => {
    const maxPreviewW = 1280;
    const scale = img.naturalWidth > maxPreviewW ? maxPreviewW / img.naturalWidth : 1;
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    drawTiledWatermark(ctx, canvas.width, canvas.height, opts);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (mode === 'image' && activeImage) {
      const img = new Image();
      img.onload = () => renderCanvasPreview(img, canvas, options);
      img.src = activeImage.url;
      return;
    }

    if (mode === 'pdf' && pdfTarget) {
      const w = 680;
      const ratio = pdfTarget.firstPageHeight / Math.max(1, pdfTarget.firstPageWidth);
      const h = Math.round(w * ratio);
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
      ctx.fillStyle = '#1E293B';
      ctx.font = 'bold 20px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(`PDF 第 1 页预览（共 ${pdfTarget.pageCount} 页）`, 42, 64);
      ctx.fillStyle = '#64748B';
      ctx.font = '14px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(pdfTarget.name, 42, 92);
      ctx.fillStyle = '#E2E8F0';
      for (let i = 0; i < 12; i += 1) {
        ctx.fillRect(42, 130 + i * 44, i % 3 === 2 ? w - 220 : w - 84, 14);
      }
      drawTiledWatermark(ctx, w, h, options);
      return;
    }

    // Empty hint preview canvas hidden by UI overlay
    canvas.width = 960;
    canvas.height = 608;
  }, [mode, activeImage, pdfTarget, options]);

  const loadImageFile = async (blob: Blob, name: string): Promise<ImageItem> => {
    const url = URL.createObjectURL(blob);
    const dimensions = await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => reject(new Error(`无法读取图片：${name}`));
      img.src = url;
    });
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      size: blob.size,
      url,
      width: dimensions.width,
      height: dimensions.height,
    };
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    setStatusMessage(null);
    const files = Array.from(fileList);

    const firstPdf = files.find((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
    if (firstPdf) {
      try {
        const bytes = new Uint8Array(await firstPdf.arrayBuffer());
        const pages = await inspectPdf(bytes);
        if (pages.length === 0) throw new Error('该 PDF 不包含可用页面');
        setMode('pdf');
        setPdfTarget({
          name: firstPdf.name,
          bytes,
          pageCount: pages.length,
          firstPageWidth: pages[0].width,
          firstPageHeight: pages[0].height,
        });
        setStatusMessage(`已载入 PDF「${firstPdf.name}」（共 ${pages.length} 页），可立即预览并导出。`);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'PDF 解析失败（可能已加密或损坏）');
      }
      return;
    }

    const imageFiles = files.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      setErrorMsg('请上传图片（JPG/PNG/WebP）或 PDF 文件。');
      return;
    }

    try {
      const loaded: ImageItem[] = [];
      for (const file of imageFiles) {
        loaded.push(await loadImageFile(file, file.name));
      }
      setMode('image');
      setImages((prev) => {
        const next = [...prev, ...loaded];
        if (!activeImageId && next.length > 0) setActiveImageId(next[0].id);
        return next;
      });
      setStatusMessage(`已加入 ${loaded.length} 张图片，所有水印仅在本地浏览器内存中绘制。`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '图片加载失败');
    }
  };

  const handleLoadSampleId = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const blob = await createSampleIdCardBlob();
      const item = await loadImageFile(blob, '示例身份证样张.png');
      setMode('image');
      setImages((prev) => [item, ...prev]);
      setActiveImageId(item.id);
      setStatusMessage('已载入本地生成的示例身份证样张（虚构信息），可直接调整水印并导出。');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '示例载入失败');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadSamplePdf = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const bytes = await createSamplePdf();
      const pages = await inspectPdf(bytes);
      setMode('pdf');
      setPdfTarget({
        name: '示例合同-4页样张.pdf',
        bytes,
        pageCount: pages.length,
        firstPageWidth: pages[0].width,
        firstPageHeight: pages[0].height,
      });
      setStatusMessage(`已本地生成 4 页示例合同 PDF（免费版支持导出 ≤${FREE_LIMITS.watermarkPdfPages} 页 PDF）。`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '示例 PDF 生成失败');
    } finally {
      setBusy(false);
    }
  };

  const renderFullResWatermarkedBlob = async (item: ImageItem): Promise<Blob> => {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`读取图片失败：${item.name}`));
      el.src = item.url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('画布初始化失败');
    if (exportFormat === 'jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0);
    drawTiledWatermark(ctx, canvas.width, canvas.height, options);

    const mime = exportFormat === 'jpeg' ? 'image/jpeg' : 'image/png';
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, mime, exportFormat === 'jpeg' ? 0.94 : undefined),
    );
    if (!blob) throw new Error('图片导出失败');
    return blob;
  };

  const handleExportCurrentImage = async () => {
    if (!activeImage) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const blob = await renderFullResWatermarkedBlob(activeImage);
      const ext = exportFormat === 'jpeg' ? 'jpg' : 'png';
      downloadBlob(blob, `${stripExtension(activeImage.name)}-watermarked.${ext}`);
      setStatusMessage(`已导出高清加水印图片（${formatBytes(blob.size)}）。`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '导出失败');
    } finally {
      setBusy(false);
    }
  };

  const handleExportBatchZip = async () => {
    if (images.length === 0) return;
    if (!isPro && images.length > FREE_LIMITS.watermarkBatchImages) {
      onRequirePro(
        `免费版支持单张高清导出；当前共 ${images.length} 张图片，升级 Pro 即可一键批量加水印并打包 ZIP。`,
      );
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const zip = new JSZip();
      const ext = exportFormat === 'jpeg' ? 'jpg' : 'png';
      for (const item of images) {
        const blob = await renderFullResWatermarkedBlob(item);
        zip.file(`${stripExtension(item.name)}-watermarked.${ext}`, blob);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(zipBlob, `watermarked-batch-${images.length}files.zip`);
      setStatusMessage(`已完成 ${images.length} 张图片批量水印并下载 ZIP。`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '批量导出失败');
    } finally {
      setBusy(false);
    }
  };

  const handleExportPdf = async () => {
    if (!pdfTarget) return;
    if (!isPro && pdfTarget.pageCount > FREE_LIMITS.watermarkPdfPages) {
      onRequirePro(
        `免费版支持导出 ≤${FREE_LIMITS.watermarkPdfPages} 页的 PDF 合同；当前文档共 ${pdfTarget.pageCount} 页，升级 Pro 解除页数限制。`,
      );
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const overlayPng = await renderWatermarkOverlayPng(
        Math.round(pdfTarget.firstPageWidth * 2),
        Math.round(pdfTarget.firstPageHeight * 2),
        options,
      );
      const { pdfBytes, pageCount } = await applyWatermarkPngToPdf(pdfTarget.bytes, overlayPng);
      downloadBytes(pdfBytes, `${stripExtension(pdfTarget.name)}-watermarked.pdf`, 'application/pdf');
      setStatusMessage(`已为全部 ${pageCount} 页叠加高清防盗水印并下载 PDF。`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF 水印导出失败');
    } finally {
      setBusy(false);
    }
  };

  const removeImage = (id: string) => {
    setImages((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) URL.revokeObjectURL(target.url);
      const next = prev.filter((i) => i.id !== id);
      if (activeImageId === id) {
        setActiveImageId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const clearAll = () => {
    images.forEach((i) => URL.revokeObjectURL(i.url));
    setImages([]);
    setActiveImageId(null);
    setPdfTarget(null);
    setStatusMessage(null);
    setErrorMsg(null);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      {/* Controls Sidebar */}
      <aside className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">一键合规场景模板</span>
            <span className="text-xs text-slate-400">点击即用</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {WATERMARK_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setOptions((prev) => ({ ...prev, text: preset.text }))}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  options.text === preset.text
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="watermark-text" className="mb-1.5 block text-sm font-semibold text-slate-900">
            水印文字（支持换行）
          </label>
          <textarea
            id="watermark-text"
            rows={2}
            value={options.text}
            onChange={(e) => setOptions((prev) => ({ ...prev, text: e.target.value }))}
            placeholder="例如：仅供租房核验使用 他用无效"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          />
          <label className="mt-2 flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={options.includeDate}
              onChange={(e) =>
                setOptions((prev) => ({
                  ...prev,
                  includeDate: e.target.checked,
                  dateText: prev.dateText || formatTimestamp(),
                }))
              }
              className="rounded border-slate-300"
            />
            <span>自动附加当日日期 ({options.dateText || formatTimestamp()})</span>
          </label>
        </div>

        <div className="space-y-3.5 border-t border-slate-100 pt-4">
          <SliderControl
            label="旋转角度"
            value={options.angle}
            min={-60}
            max={60}
            step={1}
            display={`${options.angle}°`}
            onChange={(angle) => setOptions((prev) => ({ ...prev, angle }))}
          />
          <SliderControl
            label="字体大小"
            value={options.fontSize}
            min={14}
            max={60}
            step={1}
            display={`${options.fontSize}px`}
            onChange={(fontSize) => setOptions((prev) => ({ ...prev, fontSize }))}
          />
          <SliderControl
            label="不透明度"
            value={Math.round(options.opacity * 100)}
            min={5}
            max={80}
            step={1}
            display={`${Math.round(options.opacity * 100)}%`}
            onChange={(pct) => setOptions((prev) => ({ ...prev, opacity: pct / 100 }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <SliderControl
              label="水平间距"
              value={options.gapX}
              min={30}
              max={260}
              step={5}
              display={`${options.gapX}`}
              onChange={(gapX) => setOptions((prev) => ({ ...prev, gapX }))}
            />
            <SliderControl
              label="垂直间距"
              value={options.gapY}
              min={30}
              max={220}
              step={5}
              display={`${options.gapY}`}
              onChange={(gapY) => setOptions((prev) => ({ ...prev, gapY }))}
            />
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">水印颜色</span>
            <div className="flex items-center gap-1.5">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch.hex}
                  type="button"
                  title={swatch.label}
                  onClick={() => setOptions((prev) => ({ ...prev, color: swatch.hex }))}
                  className={`h-6 w-6 rounded-full border-2 transition ${
                    options.color.toUpperCase() === swatch.hex
                      ? 'scale-110 border-blue-600'
                      : 'border-slate-300'
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                />
              ))}
              <input
                type="color"
                aria-label="自定义水印颜色"
                value={options.color}
                onChange={(e) => setOptions((prev) => ({ ...prev, color: e.target.value }))}
                className="h-6 w-7 rounded border border-slate-300 bg-transparent p-0"
              />
            </div>
          </div>

          <label className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
            <span>交错砖墙平铺（更难被AI擦除）</span>
            <input
              type="checkbox"
              checked={options.staggered}
              onChange={(e) => setOptions((prev) => ({ ...prev, staggered: e.target.checked }))}
              className="rounded border-slate-300"
            />
          </label>

          {mode === 'image' && (
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600">图片导出格式</span>
              <div className="flex overflow-hidden rounded-lg border border-slate-200 text-xs font-medium">
                {(['png', 'jpeg'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setExportFormat(fmt)}
                    className={`px-3 py-1.5 uppercase transition ${
                      exportFormat === fmt ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {fmt === 'jpeg' ? 'JPG' : 'PNG'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOptions({ ...DEFAULT_WATERMARK_OPTIONS, dateText: formatTimestamp() })}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          恢复推荐防伪参数
        </button>
      </aside>

      {/* Live Preview Stage */}
      <section className="flex flex-col gap-4">
        <div
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void handleFilesSelected(e.dataTransfer.files);
          }}
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMode('image')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === 'image' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <ImagePlus className="h-3.5 w-3.5" />
                图片 / 身份证 ({images.length})
              </button>
              <button
                type="button"
                onClick={() => setMode('pdf')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === 'pdf' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                PDF 合同 {pdfTarget ? `(${pdfTarget.pageCount}页)` : ''}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf,.pdf"
                multiple
                className="hidden"
                onChange={(e) => {
                  void handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
              >
                + 选择图片 / PDF
              </button>
              {(images.length > 0 || pdfTarget) && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  清空
                </button>
              )}
            </div>
          </div>

          {/* Preview Canvas or Dropzone */}
          {(mode === 'image' && activeImage) || (mode === 'pdf' && pdfTarget) ? (
            <div className="checker-bg flex min-h-[360px] items-center justify-center overflow-hidden rounded-xl border border-slate-200 p-4">
              <canvas
                ref={canvasRef}
                aria-label="防盗水印实时预览"
                className="max-h-[520px] w-auto max-w-full rounded-lg shadow-md"
              />
            </div>
          ) : (
            <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">
                拖入身份证照片、营业执照或 PDF 合同
              </h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                所有图片渲染与 PDF 合成均在本地浏览器内存中完成，永不经过任何服务器。
                没有现成文件？可一键载入合成样张体验效果。
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  上传本地文件
                </button>
                <button
                  type="button"
                  onClick={handleLoadSampleId}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <Sparkles className="h-4 w-4 text-blue-500" />
                  载入示例身份证样张
                </button>
                <button
                  type="button"
                  onClick={handleLoadSamplePdf}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <FileText className="h-4 w-4 text-emerald-600" />
                  载入示例合同 PDF
                </button>
              </div>
              <canvas ref={canvasRef} className="hidden" />
            </div>
          )}

          {/* Queue list for images */}
          {mode === 'image' && images.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {images.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setActiveImageId(item.id)}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                    activeImage?.id === item.id
                      ? 'border-blue-500 bg-blue-50 text-blue-900'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <img src={item.url} alt="" className="h-7 w-7 rounded object-cover" />
                  <div className="max-w-[140px]">
                    <div className="truncate font-medium">{item.name}</div>
                    <div className="tabular-nums text-[10px] text-slate-500">
                      {item.width}×{item.height} · {formatBytes(item.size)}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`移除 ${item.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeImage(item.id);
                    }}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Action bar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <div className="text-xs text-slate-500">
              {mode === 'image' ? (
                <span>
                  单张导出永久免费；批量 ZIP 导出（&gt;{FREE_LIMITS.watermarkBatchImages} 张）需 Pro 授权。
                </span>
              ) : (
                <span>
                  免费版支持 ≤{FREE_LIMITS.watermarkPdfPages} 页 PDF 导出；Pro 不限页数且支持超清中文水印。
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {mode === 'image' && activeImage && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleExportCurrentImage}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                  >
                    <Download className="h-4 w-4" />
                    导出当前高清图
                  </button>
                  {images.length > 1 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleExportBatchZip}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60"
                    >
                      {!isPro && <Crown className="h-4 w-4 text-amber-600" />}
                      批量打包 ZIP ({images.length}张)
                    </button>
                  )}
                </>
              )}
              {mode === 'pdf' && pdfTarget && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                >
                  {!isPro && pdfTarget.pageCount > FREE_LIMITS.watermarkPdfPages ? (
                    <Crown className="h-4 w-4 text-amber-300" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  导出加水印 PDF ({pdfTarget.pageCount}页)
                </button>
              )}
            </div>
          </div>

          {statusMessage && (
            <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              {statusMessage}
            </p>
          )}
          {errorMsg && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{errorMsg}</p>
          )}
        </div>
      </section>
    </div>
  );
};

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}

const SliderControl: React.FC<SliderControlProps> = ({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}) => (
  <div>
    <div className="mb-1 flex items-center justify-between text-xs">
      <span className="font-medium text-slate-700">{label}</span>
      <span className="tabular-nums font-semibold text-slate-900">{display}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full"
    />
  </div>
);
