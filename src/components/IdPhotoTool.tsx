import React, { useEffect, useRef, useState } from 'react';
import {
  Crown,
  Download,
  LayoutGrid,
  Pipette,
  Sparkles,
  Upload,
  UserCheck,
} from 'lucide-react';
import { downloadBlob, stripExtension } from '../lib/format';
import {
  hexToRgb,
  ID_BG_PRESETS,
  ID_PHOTO_SIZES,
  renderPrintSheetCanvas,
  replaceConnectedBackground,
  type RgbColor,
} from '../lib/idPhoto';
import { createSamplePortraitBlob } from '../lib/samples';

interface IdPhotoToolProps {
  isPro: boolean;
  onRequirePro: (reason: string) => void;
}

export const IdPhotoTool: React.FC<IdPhotoToolProps> = ({ isPro, onRequirePro }) => {
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState<string>('证件照');
  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);
  const [sizeId, setSizeId] = useState(ID_PHOTO_SIZES[0].id);
  const [bgHex, setBgHex] = useState<string>(ID_BG_PRESETS[0].hex);
  const [tolerance, setTolerance] = useState(52);
  const [feather, setFeather] = useState(26);
  const [zoom, setZoom] = useState(1.0);
  const [offsetY, setOffsetY] = useState(0);
  const [showGuide, setShowGuide] = useState(true);
  const [viewMode, setViewMode] = useState<'single' | 'sheet6' | 'sheet5'>('single');
  const [eyedropperActive, setEyedropperActive] = useState(false);
  const [sampledBgColor, setSampledBgColor] = useState<RgbColor | null>(null);
  const [extraSeeds, setExtraSeeds] = useState<Array<{ x: number; y: number }>>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cleanSingleCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const spec = ID_PHOTO_SIZES.find((s) => s.id === sizeId) ?? ID_PHOTO_SIZES[0];

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  const loadBlob = async (blob: Blob, name: string) => {
    setErrorMsg(null);
    const nextUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('无法读取该图片文件'));
        el.src = nextUrl;
      });
      setSourceUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setSourceImage(img);
      setSourceName(name);
      setSampledBgColor(null);
      setExtraSeeds([]);
      setZoom(1.0);
      setOffsetY(0);
      setStatusMsg(`已载入「${name}」（${img.naturalWidth}×${img.naturalHeight}），可切换纯红 / 纯蓝 / 纯白底色与冲印排版。`);
    } catch (err) {
      URL.revokeObjectURL(nextUrl);
      setErrorMsg(err instanceof Error ? err.message : '图片载入失败');
    }
  };

  const handleLoadSample = async () => {
    try {
      const blob = await createSamplePortraitBlob();
      await loadBlob(blob, '示例人像证件照.png');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '示例人像生成失败');
    }
  };

  // Render processed single photo + active preview view
  useEffect(() => {
    if (!sourceImage) return;
    const previewCanvas = previewCanvasRef.current;
    if (!previewCanvas) return;

    const w = spec.widthPx;
    const h = spec.heightPx;

    // 1. Draw cropped portrait onto exact 300 DPI single canvas
    const workCanvas = document.createElement('canvas');
    workCanvas.width = w;
    workCanvas.height = h;
    const workCtx = workCanvas.getContext('2d');
    if (!workCtx) return;

    // Cover-fit source image with zoom & vertical offset
    const imgRatio = sourceImage.naturalWidth / Math.max(1, sourceImage.naturalHeight);
    const boxRatio = w / h;
    let drawW = w;
    let drawH = h;
    if (imgRatio > boxRatio) {
      drawH = h * zoom;
      drawW = drawH * imgRatio;
    } else {
      drawW = w * zoom;
      drawH = drawW / imgRatio;
    }
    const drawX = (w - drawW) / 2;
    const drawY = (h - drawH) * 0.25 + (offsetY / 100) * h;

    workCtx.fillStyle = '#FFFFFF';
    workCtx.fillRect(0, 0, w, h);
    workCtx.drawImage(sourceImage, drawX, drawY, drawW, drawH);

    // 2. Replace connected background using BFS flood-fill + feathering
    const imgData = workCtx.getImageData(0, 0, w, h);
    const replaced = replaceConnectedBackground(imgData.data, w, h, {
      targetColor: hexToRgb(bgHex),
      seedColor: sampledBgColor ?? undefined,
      tolerance,
      feather,
      seedPoints: extraSeeds,
    });
    const outData = new ImageData(new Uint8ClampedArray(replaced), w, h);
    workCtx.putImageData(outData, 0, 0);
    cleanSingleCanvasRef.current = workCanvas;

    // 3. Render onto visible preview canvas
    const outCtx = previewCanvas.getContext('2d');
    if (!outCtx) return;

    if (viewMode === 'single') {
      previewCanvas.width = w;
      previewCanvas.height = h;
      outCtx.drawImage(workCanvas, 0, 0);
      if (showGuide) {
        outCtx.save();
        outCtx.strokeStyle = 'rgba(255,255,255,0.75)';
        outCtx.lineWidth = 2;
        outCtx.setLineDash([6, 6]);
        outCtx.beginPath();
        outCtx.ellipse(w / 2, h * 0.39, w * 0.26, h * 0.24, 0, 0, Math.PI * 2);
        outCtx.stroke();
        outCtx.restore();
      }
    } else {
      const sheet = renderPrintSheetCanvas(
        workCanvas,
        spec,
        viewMode === 'sheet6' ? '6inch' : '5inch',
        !isPro,
      );
      previewCanvas.width = sheet.width;
      previewCanvas.height = sheet.height;
      outCtx.drawImage(sheet, 0, 0);
    }
  }, [sourceImage, spec, bgHex, tolerance, feather, zoom, offsetY, showGuide, viewMode, sampledBgColor, extraSeeds, isPro]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!eyedropperActive || viewMode !== 'single' || !cleanSingleCanvasRef.current || !sourceImage) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * spec.widthPx);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * spec.heightPx);

    // Sample color from original cropped draw before background replacement
    const tmp = document.createElement('canvas');
    tmp.width = spec.widthPx;
    tmp.height = spec.heightPx;
    const tctx = tmp.getContext('2d');
    if (!tctx) return;
    const imgRatio = sourceImage.naturalWidth / Math.max(1, sourceImage.naturalHeight);
    const boxRatio = spec.widthPx / spec.heightPx;
    let drawW = spec.widthPx;
    let drawH = spec.heightPx;
    if (imgRatio > boxRatio) {
      drawH = spec.heightPx * zoom;
      drawW = drawH * imgRatio;
    } else {
      drawW = spec.widthPx * zoom;
      drawH = drawW / imgRatio;
    }
    const drawX = (spec.widthPx - drawW) / 2;
    const drawY = (spec.heightPx - drawH) * 0.25 + (offsetY / 100) * spec.heightPx;
    tctx.drawImage(sourceImage, drawX, drawY, drawW, drawH);
    const px = tctx.getImageData(
      Math.min(spec.widthPx - 1, Math.max(0, x)),
      Math.min(spec.heightPx - 1, Math.max(0, y)),
      1,
      1,
    ).data;
    setSampledBgColor({ r: px[0], g: px[1], b: px[2] });
    setExtraSeeds((prev) => [...prev.slice(-4), { x, y }]);
    setEyedropperActive(false);
    setStatusMsg('已吸取点击处作为背景基准色并重新抠图。');
  };

  const handleDownloadSingle = async (fmt: 'jpeg' | 'png') => {
    const work = cleanSingleCanvasRef.current;
    if (!work) return;
    const mime = fmt === 'jpeg' ? 'image/jpeg' : 'image/png';
    const blob = await new Promise<Blob | null>((resolve) =>
      work.toBlob(resolve, mime, fmt === 'jpeg' ? 0.96 : undefined),
    );
    if (!blob) return;
    downloadBlob(
      blob,
      `${stripExtension(sourceName)}-${spec.id}.${fmt === 'jpeg' ? 'jpg' : 'png'}`,
    );
    setStatusMsg(`已导出 ${spec.label} (${spec.widthPx}×${spec.heightPx}px) 证件照。`);
  };

  const handleDownloadSheet = async (paper: '6inch' | '5inch') => {
    const work = cleanSingleCanvasRef.current;
    if (!work) return;
    if (!isPro) {
      onRequirePro(
        `升级 Pro 即可导出无水印 300 DPI ${paper === '6inch' ? '6 寸' : '5 寸'}相纸自动冲印排版原图，可直接拿去照相馆 ¥1 冲印。`,
      );
      return;
    }
    const sheet = renderPrintSheetCanvas(work, spec, paper, false);
    const blob = await new Promise<Blob | null>((resolve) => sheet.toBlob(resolve, 'image/jpeg', 0.96));
    if (!blob) return;
    downloadBlob(blob, `${stripExtension(sourceName)}-${spec.id}-${paper}-300dpi.jpg`);
    setStatusMsg(`已导出无水印 ${paper === '6inch' ? '6 寸' : '5 寸'}冲印排版大图（300 DPI）。`);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[350px_1fr]">
      {/* Controls */}
      <aside className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <span className="mb-2 block text-sm font-semibold text-slate-900">1. 选择目标底色</span>
          <div className="grid grid-cols-3 gap-2">
            {ID_BG_PRESETS.map((bg) => (
              <button
                key={bg.id}
                type="button"
                onClick={() => setBgHex(bg.hex)}
                className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                  bgHex.toUpperCase() === bg.hex
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                }`}
              >
                <span
                  className="h-4 w-4 shrink-0 rounded-full border border-slate-300"
                  style={{ backgroundColor: bg.hex }}
                />
                <span className="truncate">{bg.label}</span>
              </button>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
            <span>自定义色值</span>
            <input
              type="color"
              aria-label="自定义证件照底色"
              value={bgHex}
              onChange={(e) => setBgHex(e.target.value)}
              className="h-7 w-10 rounded border border-slate-300"
            />
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <label htmlFor="id-size-select" className="mb-1.5 block text-sm font-semibold text-slate-900">
            2. 标准证件照尺寸 (300 DPI)
          </label>
          <select
            id="id-size-select"
            value={sizeId}
            onChange={(e) => setSizeId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
          >
            {ID_PHOTO_SIZES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} · {s.mmLabel} ({s.widthPx}×{s.heightPx}px)
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">3. 智能抠图与构图微调</span>
            {sourceImage && viewMode === 'single' && (
              <button
                type="button"
                onClick={() => setEyedropperActive((prev) => !prev)}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  eyedropperActive
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Pipette className="h-3 w-3" />
                {eyedropperActive ? '点击照片背景取色' : '吸管取背景'}
              </button>
            )}
          </div>

          <MiniSlider label="背景容差" value={tolerance} min={15} max={140} unit="" onChange={setTolerance} />
          <MiniSlider label="边缘羽化" value={feather} min={0} max={60} unit="" onChange={setFeather} />
          <MiniSlider
            label="人像缩放"
            value={Math.round(zoom * 100)}
            min={85}
            max={160}
            unit="%"
            onChange={(v) => setZoom(v / 100)}
          />
          <MiniSlider label="上下位置" value={offsetY} min={-25} max={25} unit="%" onChange={setOffsetY} />

          <label className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
            <span>显示人像头顶定位辅助线</span>
            <input
              type="checkbox"
              checked={showGuide}
              onChange={(e) => setShowGuide(e.target.checked)}
              className="rounded border-slate-300"
            />
          </label>
        </div>
      </aside>

      {/* Preview Stage */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void loadBlob(file, file.name);
            e.target.value = '';
          }}
        />

        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'single', label: '单张证件照', icon: UserCheck },
                { id: 'sheet6', label: '6寸冲印排版', icon: LayoutGrid },
                { id: 'sheet5', label: '5寸冲印排版', icon: LayoutGrid },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            <Upload className="h-3.5 w-3.5" />
            上传人像照片
          </button>
        </div>

        {!sourceImage ? (
          <div className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <UserCheck className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-bold text-slate-900">上传纯色背景正面人像，一键换底与排版</h3>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
              采用边缘泛洪算法（BFS Flood-Fill）替换外围背景，有效保护白衬衫/深色衣物不被误抠。
              支持 1 寸、2 寸、护照小 2 寸及 6 寸相纸自动排版导出。
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                选择本地人像
              </button>
              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <Sparkles className="h-4 w-4 text-blue-500" />
                载入示例人像体验
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="checker-bg flex min-h-[380px] items-center justify-center overflow-hidden rounded-xl border border-slate-200 p-4">
              <canvas
                ref={previewCanvasRef}
                onClick={handleCanvasClick}
                aria-label="证件照换底预览"
                className={`max-h-[460px] w-auto max-w-full rounded-lg shadow-lg ${
                  eyedropperActive ? 'cursor-crosshair ring-2 ring-blue-500' : ''
                }`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div className="text-xs text-slate-500">
                单张标准尺寸（{spec.widthPx}×{spec.heightPx}px）免费下载；6 寸 / 5 寸无水印 300 DPI 排版原图需 Pro。
              </div>
              <div className="flex flex-wrap gap-2">
                {viewMode === 'single' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleDownloadSingle('jpeg')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                    >
                      <Download className="h-4 w-4" />
                      导出单张 JPG
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadSingle('png')}
                      className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                    >
                      导出 PNG
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleDownloadSheet(viewMode === 'sheet6' ? '6inch' : '5inch')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-100"
                  >
                    {!isPro && <Crown className="h-4 w-4 text-amber-600" />}
                    <Download className="h-4 w-4" />
                    导出 {viewMode === 'sheet6' ? '6 寸' : '5 寸'}冲印排版 (300 DPI)
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {statusMsg && (
          <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">{statusMsg}</p>
        )}
        {errorMsg && (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{errorMsg}</p>
        )}
      </section>
    </div>
  );
};

interface MiniSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (value: number) => void;
}

const MiniSlider: React.FC<MiniSliderProps> = ({ label, value, min, max, unit, onChange }) => (
  <div>
    <div className="mb-1 flex items-center justify-between text-xs">
      <span className="font-medium text-slate-700">{label}</span>
      <span className="tabular-nums font-semibold text-slate-900">
        {value}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full"
    />
  </div>
);
