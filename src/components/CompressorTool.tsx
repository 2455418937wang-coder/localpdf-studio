import React, { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Crown,
  Download,
  Eye,
  ImageDown,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { FREE_LIMITS } from '../lib/constants';
import { downloadBlob, formatBytes, formatSavingsPercent, stripExtension } from '../lib/format';
import { createSampleHighResPhotoBlob } from '../lib/samples';

type OutputFormat = 'keep' | 'image/webp' | 'image/jpeg' | 'image/png';

interface CompressItem {
  id: string;
  name: string;
  originalType: string;
  originalSize: number;
  originalUrl: string;
  width: number;
  height: number;
  outputSize: number | null;
  outputWidth: number | null;
  outputHeight: number | null;
  outputType: string | null;
  outputBlob: Blob | null;
  outputUrl: string | null;
  processing: boolean;
  error: string | null;
}

interface CompressorToolProps {
  isPro: boolean;
  onRequirePro: (reason: string) => void;
}

function resolveMime(format: OutputFormat, originalType: string): string {
  if (format !== 'keep') return format;
  if (originalType === 'image/png' || originalType === 'image/jpeg' || originalType === 'image/webp') {
    return originalType;
  }
  return 'image/webp';
}

function mimeToExt(mime: string): string {
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/png') return 'png';
  return 'jpg';
}

export const CompressorTool: React.FC<CompressorToolProps> = ({ isPro, onRequirePro }) => {
  const [items, setItems] = useState<CompressItem[]>([]);
  const [format, setFormat] = useState<OutputFormat>('image/webp');
  const [quality, setQuality] = useState(82);
  const [maxDimension, setMaxDimension] = useState(1920);
  const [bgFill, setBgFill] = useState('#FFFFFF');
  const [compareItem, setCompareItem] = useState<CompressItem | null>(null);
  const [compareSplit, setCompareSplit] = useState(50);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const itemsRef = useRef<CompressItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    return () => {
      itemsRef.current.forEach((item) => {
        URL.revokeObjectURL(item.originalUrl);
        if (item.outputUrl) URL.revokeObjectURL(item.outputUrl);
      });
    };
  }, []);

  const processOne = async (
    item: CompressItem,
    targetFormat: OutputFormat,
    targetQuality: number,
    targetMaxDim: number,
    targetBgFill: string,
  ): Promise<Partial<CompressItem>> => {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('图片解码失败'));
      el.src = item.originalUrl;
    });

    let outW = img.naturalWidth;
    let outH = img.naturalHeight;
    if (targetMaxDim > 0 && (outW > targetMaxDim || outH > targetMaxDim)) {
      const ratio = targetMaxDim / Math.max(outW, outH);
      outW = Math.max(1, Math.round(outW * ratio));
      outH = Math.max(1, Math.round(outH * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('画布初始化失败');

    const mime = resolveMime(targetFormat, item.originalType);
    if (mime === 'image/jpeg') {
      ctx.fillStyle = targetBgFill;
      ctx.fillRect(0, 0, outW, outH);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, outW, outH);

    const qualityParam = mime === 'image/png' ? undefined : Math.min(1, Math.max(0.1, targetQuality / 100));
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, qualityParam));
    if (!blob) throw new Error('图片编码失败');

    const nextUrl = URL.createObjectURL(blob);
    return {
      outputBlob: blob,
      outputUrl: nextUrl,
      outputSize: blob.size,
      outputType: mime,
      outputWidth: outW,
      outputHeight: outH,
      processing: false,
      error: null,
    };
  };

  useEffect(() => {
    if (items.length === 0) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setBusy(true);
      for (const item of itemsRef.current) {
        if (cancelled) break;
        try {
          const patch = await processOne(item, format, quality, maxDimension, bgFill);
          if (cancelled) {
            if (patch.outputUrl) URL.revokeObjectURL(patch.outputUrl);
            break;
          }
          setItems((prev) =>
            prev.map((curr) => {
              if (curr.id !== item.id) return curr;
              if (curr.outputUrl && curr.outputUrl !== patch.outputUrl) {
                URL.revokeObjectURL(curr.outputUrl);
              }
              return { ...curr, ...patch };
            }),
          );
        } catch (err) {
          setItems((prev) =>
            prev.map((curr) =>
              curr.id === item.id
                ? {
                    ...curr,
                    processing: false,
                    error: err instanceof Error ? err.message : '压缩失败',
                  }
                : curr,
            ),
          );
        }
      }
      if (!cancelled) setBusy(false);
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // Re-run compression when settings or queue size change
  }, [items.length, format, quality, maxDimension, bgFill]);

  const addBlobs = async (entries: Array<{ blob: Blob; name: string }>) => {
    setErrorMsg(null);
    const loaded: CompressItem[] = [];
    for (const { blob, name } of entries) {
      const url = URL.createObjectURL(blob);
      try {
        const dim = await new Promise<{ width: number; height: number }>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
          img.onerror = () => reject(new Error(`无法解析图片：${name}`));
          img.src = url;
        });
        loaded.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name,
          originalType: blob.type || 'image/png',
          originalSize: blob.size,
          originalUrl: url,
          width: dim.width,
          height: dim.height,
          outputSize: null,
          outputWidth: null,
          outputHeight: null,
          outputType: null,
          outputBlob: null,
          outputUrl: null,
          processing: true,
          error: null,
        });
      } catch (err) {
        URL.revokeObjectURL(url);
        setErrorMsg(err instanceof Error ? err.message : '图片读取失败');
      }
    }
    if (loaded.length > 0) {
      setItems((prev) => [...prev, ...loaded]);
    }
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      setErrorMsg('请选择 PNG、JPG、WebP、BMP 或 GIF 图片文件。');
      return;
    }
    await addBlobs(files.map((f) => ({ blob: f, name: f.name })));
  };

  const handleLoadSample = async () => {
    setBusy(true);
    try {
      const blob = await createSampleHighResPhotoBlob();
      await addBlobs([{ blob, name: '示例高清风景-1920x1280.png' }]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '示例图生成失败');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadOne = (item: CompressItem) => {
    if (!item.outputBlob || !item.outputType) return;
    downloadBlob(item.outputBlob, `${stripExtension(item.name)}-compressed.${mimeToExt(item.outputType)}`);
  };

  const handleDownloadZip = async () => {
    const ready = items.filter((i) => i.outputBlob && i.outputType);
    if (ready.length === 0) return;
    if (!isPro && ready.length > FREE_LIMITS.compressorBatchImages) {
      onRequirePro(
        `免费版支持单次打包 ≤${FREE_LIMITS.compressorBatchImages} 张图片；当前队列共 ${ready.length} 张，升级 Pro 解锁 50+ 张无限批量压缩转换。`,
      );
      return;
    }
    setBusy(true);
    try {
      const zip = new JSZip();
      ready.forEach((item, idx) => {
        if (!item.outputBlob || !item.outputType) return;
        const ext = mimeToExt(item.outputType);
        zip.file(`${stripExtension(item.name)}-${idx + 1}.${ext}`, item.outputBlob);
      });
      const blob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(blob, `compressed-images-${ready.length}files.zip`);
    } finally {
      setBusy(false);
    }
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        URL.revokeObjectURL(target.originalUrl);
        if (target.outputUrl) URL.revokeObjectURL(target.outputUrl);
      }
      return prev.filter((i) => i.id !== id);
    });
  };

  const clearAll = () => {
    items.forEach((item) => {
      URL.revokeObjectURL(item.originalUrl);
      if (item.outputUrl) URL.revokeObjectURL(item.outputUrl);
    });
    setItems([]);
    setCompareItem(null);
  };

  const totalOrig = items.reduce((acc, i) => acc + i.originalSize, 0);
  const totalOut = items.reduce((acc, i) => acc + (i.outputSize ?? i.originalSize), 0);

  return (
    <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
      {/* Settings */}
      <aside className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <label className="mb-2 block text-sm font-semibold text-slate-900">输出格式转换</label>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'image/webp', label: 'WebP (体积最小)' },
                { id: 'image/jpeg', label: 'JPG (通用兼容)' },
                { id: 'image/png', label: 'PNG (透明无损)' },
                { id: 'keep', label: '保持原格式' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFormat(opt.id)}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  format === opt.id
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900">压缩画质</span>
            <span className="tabular-nums font-bold text-blue-700">{quality}%</span>
          </div>
          <input
            type="range"
            min={20}
            max={100}
            step={2}
            value={quality}
            onChange={(e) => setQuality(Number(e.target.value))}
            disabled={format === 'image/png'}
            className="w-full disabled:opacity-40"
          />
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {[
              { label: '极致瘦身', q: 60 },
              { label: '均衡高清', q: 82 },
              { label: '近无损', q: 94 },
            ].map((p) => (
              <button
                key={p.q}
                type="button"
                disabled={format === 'image/png'}
                onClick={() => setQuality(p.q)}
                className={`rounded-lg border py-1 text-[11px] font-medium transition disabled:opacity-40 ${
                  quality === p.q
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {p.label} {p.q}%
              </button>
            ))}
          </div>
          {format === 'image/png' && (
            <p className="mt-2 text-[11px] leading-relaxed text-amber-700">
              说明：浏览器原生 PNG 编码为无损压缩，忽略质量滑块；如需大幅缩小体积请选择 WebP / JPG 或限制最大边长。
            </p>
          )}
        </div>

        <div className="border-t border-slate-100 pt-4">
          <label htmlFor="max-dim-select" className="mb-1.5 block text-sm font-semibold text-slate-900">
            最大边长限制（保持比例）
          </label>
          <select
            id="max-dim-select"
            value={maxDimension}
            onChange={(e) => setMaxDimension(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
          >
            <option value={0}>保持原始分辨率</option>
            <option value={2560}>限制 2560px (2K 超清)</option>
            <option value={1920}>限制 1920px (FHD 推荐)</option>
            <option value={1280}>限制 1280px (网页/微信)</option>
            <option value={800}>限制 800px (缩略图/邮件)</option>
          </select>
        </div>

        {format === 'image/jpeg' && (
          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            <span className="text-xs font-medium text-slate-700">透明背景转 JPG 填充色</span>
            <input
              type="color"
              aria-label="透明背景填充色"
              value={bgFill}
              onChange={(e) => setBgFill(e.target.value)}
              className="h-7 w-9 rounded border border-slate-300"
            />
          </div>
        )}
      </aside>

      {/* Queue Panel */}
      <section
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void handleFilesSelected(e.dataTransfer.files);
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            void handleFilesSelected(e.target.files);
            e.target.value = '';
          }}
        />

        {items.length === 0 ? (
          <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <ImageDown className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-bold text-slate-900">拖入多张图片批量压缩或互转格式</h3>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
              支持 PNG / JPG / WebP 双向互转与等比缩放，压缩前后画质与字节实时可见。
              免费版支持单批 ≤{FREE_LIMITS.compressorBatchImages} 张 ZIP 打包。
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                选择多张图片
              </button>
              <button
                type="button"
                onClick={handleLoadSample}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <Sparkles className="h-4 w-4 text-blue-500" />
                生成示例高清图体验
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-semibold text-slate-900">队列 {items.length} 张</span>
                <span className="tabular-nums text-slate-500">
                  {formatBytes(totalOrig)} → <strong className="text-slate-900">{formatBytes(totalOut)}</strong>
                </span>
                <span
                  className={`tabular-nums rounded-full px-2 py-0.5 font-bold ${
                    totalOut <= totalOrig ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {formatSavingsPercent(totalOrig, totalOut)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                >
                  + 继续添加
                </button>
                <button
                  type="button"
                  onClick={clearAll}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100"
                >
                  清空
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {items.map((item) => {
                const saving = item.outputSize !== null ? formatSavingsPercent(item.originalSize, item.outputSize) : '处理中…';
                return (
                  <div key={item.id} className="flex flex-wrap items-center gap-3 p-3.5 sm:flex-nowrap">
                    <img
                      src={item.outputUrl ?? item.originalUrl}
                      alt={item.name}
                      className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-slate-900">{item.name}</div>
                      <div className="tabular-nums mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span>
                          {item.width}×{item.height}
                          {item.outputWidth && item.outputWidth !== item.width
                            ? ` → ${item.outputWidth}×${item.outputHeight}`
                            : ''}
                        </span>
                        <span>·</span>
                        <span>
                          {formatBytes(item.originalSize)}
                          {item.outputSize !== null ? ` → ${formatBytes(item.outputSize)}` : ''}
                        </span>
                        {item.outputType && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-700">
                            {mimeToExt(item.outputType)}
                          </span>
                        )}
                      </div>
                      {item.error && <p className="mt-1 text-xs text-red-600">{item.error}</p>}
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`tabular-nums rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          item.outputSize !== null && item.outputSize <= item.originalSize
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {saving}
                      </span>
                      {item.outputUrl && (
                        <button
                          type="button"
                          title="对比原图与压缩结果"
                          onClick={() => {
                            setCompareSplit(50);
                            setCompareItem(item);
                          }}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!item.outputBlob}
                        title="下载此图片"
                        onClick={() => handleDownloadOne(item)}
                        className="rounded-lg bg-blue-600 p-1.5 text-white hover:bg-blue-700 disabled:opacity-40"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="移除"
                        onClick={() => removeItem(item.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-xs text-slate-500">
                {busy ? '正在本地并行重编码…' : `免费支持 ≤${FREE_LIMITS.compressorBatchImages} 张批量 ZIP 下载。`}
              </span>
              <button
                type="button"
                disabled={busy || items.every((i) => !i.outputBlob)}
                onClick={handleDownloadZip}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                {!isPro && items.length > FREE_LIMITS.compressorBatchImages ? (
                  <Crown className="h-4 w-4 text-amber-300" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                全部打包下载 ZIP ({items.length}张)
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{errorMsg}</p>
        )}
      </section>

      {/* Before/After Compare Modal */}
      {compareItem && compareItem.outputUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setCompareItem(null)}
        >
          <div
            className="relative w-full max-w-3xl rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">压缩前后细节对比 · {compareItem.name}</h3>
                <p className="tabular-nums text-xs text-slate-500">
                  左侧原图 ({formatBytes(compareItem.originalSize)}) ｜ 右侧压缩后 (
                  {formatBytes(compareItem.outputSize ?? 0)})
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭对比"
                onClick={() => setCompareItem(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="checker-bg relative mx-auto aspect-video w-full overflow-hidden rounded-xl border border-slate-200">
              <img
                src={compareItem.outputUrl}
                alt="压缩后"
                className="absolute inset-0 h-full w-full object-contain"
              />
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
              >
                <img
                  src={compareItem.originalUrl}
                  alt="原图"
                  className="h-full w-full object-contain"
                />
              </div>
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(15,23,42,0.4)]"
                style={{ left: `${compareSplit}%` }}
              />
            </div>
            <div className="mt-3 flex items-center gap-3">
              <span className="text-xs font-medium text-slate-500">原图</span>
              <input
                type="range"
                min={0}
                max={100}
                value={compareSplit}
                onChange={(e) => setCompareSplit(Number(e.target.value))}
                className="flex-1"
              />
              <span className="text-xs font-medium text-slate-500">压缩后</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
