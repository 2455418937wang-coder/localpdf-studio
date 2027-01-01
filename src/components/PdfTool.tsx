import React, { useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  ArrowDown,
  ArrowUp,
  Crown,
  Download,
  FilePlus2,
  FileText,
  Layers,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FREE_LIMITS } from '../lib/constants';
import { downloadBlob, downloadBytes, formatBytes, stripExtension } from '../lib/format';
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
  type PdfPageInfo,
} from '../lib/pdfOps';

interface MergeItem {
  id: string;
  name: string;
  size: number;
  pageCount: number;
  bytes: Uint8Array;
}

interface EditablePage extends PdfPageInfo {
  id: string;
  rotateDelta: number;
  selected: boolean;
}

interface PdfToolProps {
  isPro: boolean;
  onRequirePro: (reason: string) => void;
}

type PdfSubMode = 'merge' | 'split' | 'rotate';

export const PdfTool: React.FC<PdfToolProps> = ({ isPro, onRequirePro }) => {
  const [subMode, setSubMode] = useState<PdfSubMode>('merge');
  const [mergeList, setMergeList] = useState<MergeItem[]>([]);
  const [sourcePdfName, setSourcePdfName] = useState<string | null>(null);
  const [sourcePdfBytes, setSourcePdfBytes] = useState<Uint8Array | null>(null);
  const [pages, setPages] = useState<EditablePage[]>([]);
  const [rangeText, setRangeText] = useState('1-2');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mergeInputRef = useRef<HTMLInputElement | null>(null);
  const singleInputRef = useRef<HTMLInputElement | null>(null);

  const loadSinglePdfBytes = async (bytes: Uint8Array, name: string) => {
    const info = await inspectPdf(bytes);
    setSourcePdfName(name);
    setSourcePdfBytes(bytes);
    setPages(
      info.map((p) => ({
        ...p,
        id: `p-${p.index}-${Math.random().toString(36).slice(2, 6)}`,
        rotateDelta: 0,
        selected: p.pageNumber <= 2,
      })),
    );
    setRangeText(info.length >= 2 ? '1-2' : '1');
    setStatusMsg(`已解析「${name}」，共 ${info.length} 页。`);
  };

  const handleAddMergeFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    setStatusMsg(null);
    const added: MergeItem[] = [];
    for (const file of Array.from(fileList)) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const info = await inspectPdf(bytes);
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          size: file.size,
          pageCount: info.length,
          bytes,
        });
      } catch {
        setErrorMsg(`无法解析 PDF：${file.name}（可能已加密或文件损坏）`);
      }
    }
    if (added.length > 0) {
      setMergeList((prev) => [...prev, ...added]);
      setStatusMsg(`已添加 ${added.length} 个 PDF 文件。`);
    }
  };

  const handleSingleFileSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    try {
      const file = fileList[0];
      const bytes = new Uint8Array(await file.arrayBuffer());
      await loadSinglePdfBytes(bytes, file.name);
    } catch {
      setErrorMsg('PDF 读取失败，请确认文件未损坏且无打开密码。');
    }
  };

  const handleLoadSample = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const sample1 = await createSamplePdf();
      if (subMode === 'merge') {
        const sample2 = await createSamplePdf();
        setMergeList([
          { id: 's1', name: '示例合同-第一部分.pdf', size: sample1.byteLength, pageCount: 4, bytes: sample1 },
          { id: 's2', name: '示例附件-第二部分.pdf', size: sample2.byteLength, pageCount: 4, bytes: sample2 },
        ]);
        setStatusMsg('已本地生成 2 份示例 PDF（共 8 页），可直接调整顺序并合并下载。');
      } else {
        await loadSinglePdfBytes(sample1, '示例合同-4页.pdf');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '示例 PDF 生成失败');
    } finally {
      setBusy(false);
    }
  };

  const moveMergeItem = (index: number, delta: -1 | 1) => {
    setMergeList((prev) => {
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, moved);
      return copy;
    });
  };

  const handleMergeExport = async () => {
    if (mergeList.length < 2) {
      setErrorMsg('请至少添加 2 个 PDF 文件再执行合并。');
      return;
    }
    if (!isPro && mergeList.length > FREE_LIMITS.pdfMergeFiles) {
      onRequirePro(
        `免费版支持合并 ≤${FREE_LIMITS.pdfMergeFiles} 个 PDF 文件；当前共 ${mergeList.length} 个，升级 Pro 解除合并数量限制。`,
      );
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const outBytes = await mergePdfBuffers(mergeList.map((m) => m.bytes));
      const totalPages = mergeList.reduce((acc, m) => acc + m.pageCount, 0);
      downloadBytes(outBytes, `merged-${totalPages}pages.pdf`, 'application/pdf');
      setStatusMsg(`合并成功！共 ${totalPages} 页，输出 ${formatBytes(outBytes.byteLength)}。`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF 合并失败');
    } finally {
      setBusy(false);
    }
  };

  const applyRangeSelection = () => {
    if (pages.length === 0) return;
    const parsed = parsePageRanges(rangeText, pages.length);
    if (parsed.invalidTokens.length > 0) {
      setErrorMsg(`页码超出范围或格式有误：${parsed.invalidTokens.join(', ')}`);
      return;
    }
    setErrorMsg(null);
    const chosen = new Set(parsed.pages);
    setPages((prev) => prev.map((p) => ({ ...p, selected: chosen.has(p.pageNumber) })));
    setStatusMsg(`已按范围选中 ${parsed.pages.length} 页：${parsed.pages.join(', ')}`);
  };

  const selectedPageNumbers = pages.filter((p) => p.selected).map((p) => p.pageNumber);

  const handleExtractSinglePdf = async () => {
    if (!sourcePdfBytes || !sourcePdfName) return;
    if (selectedPageNumbers.length === 0) {
      setErrorMsg('请至少勾选一页进行提取。');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const out = await extractPdfPages(sourcePdfBytes, selectedPageNumbers);
      downloadBytes(
        out,
        `${stripExtension(sourcePdfName)}-extracted-${selectedPageNumbers.length}p.pdf`,
        'application/pdf',
      );
      setStatusMsg(`已提取 ${selectedPageNumbers.length} 页并导出新 PDF（${formatBytes(out.byteLength)}）。`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '提取页面失败');
    } finally {
      setBusy(false);
    }
  };

  const handleSplitToZip = async () => {
    if (!sourcePdfBytes || !sourcePdfName) return;
    const targets = selectedPageNumbers.length > 0 ? selectedPageNumbers : pages.map((p) => p.pageNumber);
    if (!isPro && targets.length > FREE_LIMITS.pdfSplitZipPages) {
      onRequirePro(
        `免费版支持按页拆分 ZIP ≤${FREE_LIMITS.pdfSplitZipPages} 页；当前待拆分 ${targets.length} 页，升级 Pro 解除限制。`,
      );
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const singles = await splitPdfToSinglePages(sourcePdfBytes, targets);
      const zip = new JSZip();
      const base = stripExtension(sourcePdfName);
      for (const item of singles) {
        zip.file(`${base}-page-${String(item.pageNumber).padStart(2, '0')}.pdf`, item.bytes);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(zipBlob, `${base}-split-${singles.length}pages.zip`);
      setStatusMsg(`已拆分为 ${singles.length} 份单页 PDF 并打包下载 ZIP。`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '拆分 ZIP 失败');
    } finally {
      setBusy(false);
    }
  };

  const rotatePage = (id: string, delta: number) => {
    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, rotateDelta: normalizeRotation(p.rotateDelta + delta) } : p)),
    );
  };

  const rotateAll = (delta: number) => {
    setPages((prev) =>
      prev.map((p) => ({ ...p, rotateDelta: normalizeRotation(p.rotateDelta + delta) })),
    );
  };

  const movePage = (idx: number, delta: -1 | 1) => {
    setPages((prev) => {
      const next = idx + delta;
      if (next < 0 || next >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(next, 0, moved);
      return copy;
    });
  };

  const handleSaveRotatedPdf = async () => {
    if (!sourcePdfBytes || !sourcePdfName || pages.length === 0) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const out = await reorderAndRotatePdf(
        sourcePdfBytes,
        pages.map((p) => ({ originalIndex: p.index, rotateDelta: p.rotateDelta })),
      );
      downloadBytes(out, `${stripExtension(sourcePdfName)}-edited.pdf`, 'application/pdf');
      setStatusMsg(`已按当前顺序与旋转角度导出 PDF（共 ${pages.length} 页，${formatBytes(out.byteLength)}）。`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '导出 PDF 失败');
    } finally {
      setBusy(false);
    }
  };

  const totalMergePages = mergeList.reduce((acc, m) => acc + m.pageCount, 0);
  const totalMergeBytes = mergeList.reduce((acc, m) => acc + m.size, 0);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      {/* Sub-mode tabs */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'merge', label: '合并 PDF', icon: Layers },
              { id: 'split', label: '拆分 / 提取页', icon: Scissors },
              { id: 'rotate', label: '旋转与重排', icon: RotateCw },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSubMode(id);
                setErrorMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                subMode === id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleLoadSample}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
        >
          <Sparkles className="h-3.5 w-3.5 text-blue-600" />
          {subMode === 'merge' ? '生成 2 份示例 PDF' : '生成 4 页示例 PDF'}
        </button>
      </div>

      {/* MERGE VIEW */}
      {subMode === 'merge' && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void handleAddMergeFiles(e.dataTransfer.files);
          }}
        >
          <input
            ref={mergeInputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              void handleAddMergeFiles(e.target.files);
              e.target.value = '';
            }}
          />

          {mergeList.length === 0 ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <FilePlus2 className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">拖入多个 PDF 文件按顺序合并</h3>
              <p className="mt-1.5 text-xs text-slate-500">
                纯前端 pdf-lib 无损拼接，保持原矢量文字清晰度；免费支持 ≤{FREE_LIMITS.pdfMergeFiles} 份合并。
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => mergeInputRef.current?.click()}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  选择多个 PDF
                </button>
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  生成示例 PDF 体验
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span className="tabular-nums font-medium">
                  共 {mergeList.length} 份文件 · {totalMergePages} 页 · {formatBytes(totalMergeBytes)}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => mergeInputRef.current?.click()}
                    className="rounded-lg bg-blue-50 px-3 py-1.5 font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    + 继续添加 PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setMergeList([])}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50"
                  >
                    清空列表
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {mergeList.map((item, idx) => (
                  <div key={item.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="tabular-nums flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600">
                      {idx + 1}
                    </span>
                    <FileText className="h-5 w-5 shrink-0 text-red-500" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-slate-900">{item.name}</div>
                      <div className="tabular-nums text-xs text-slate-500">
                        {item.pageCount} 页 · {formatBytes(item.size)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        aria-label="上移"
                        onClick={() => moveMergeItem(idx, -1)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === mergeList.length - 1}
                        aria-label="下移"
                        onClick={() => moveMergeItem(idx, 1)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="删除"
                        onClick={() => setMergeList((prev) => prev.filter((m) => m.id !== item.id))}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-xs text-slate-500">
                  提示：点击 ↑ / ↓ 调整拼接顺序。免费版支持合并 ≤{FREE_LIMITS.pdfMergeFiles} 份文件。
                </span>
                <button
                  type="button"
                  disabled={busy || mergeList.length < 2}
                  onClick={handleMergeExport}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                >
                  {!isPro && mergeList.length > FREE_LIMITS.pdfMergeFiles ? (
                    <Crown className="h-4 w-4 text-amber-300" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  合并并下载 PDF（{totalMergePages} 页）
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SPLIT & ROTATE VIEWS */}
      {(subMode === 'split' || subMode === 'rotate') && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void handleSingleFileSelected(e.dataTransfer.files);
          }}
        >
          <input
            ref={singleInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              void handleSingleFileSelected(e.target.files);
              e.target.value = '';
            }}
          />

          {pages.length === 0 ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                {subMode === 'split' ? <Scissors className="h-6 w-6" /> : <RotateCw className="h-6 w-6" />}
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">
                {subMode === 'split' ? '上传 PDF 按页码拆分或提取指定页' : '上传 PDF 逐页旋转方向或调整顺序'}
              </h3>
              <p className="mt-1.5 text-xs text-slate-500">
                支持 A4 / Letter / 扫描件等任意尺寸页面，完整保留原书签与清晰度。
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => singleInputRef.current?.click()}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  选择本地 PDF
                </button>
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  生成 4 页示例 PDF
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-slate-900">{sourcePdfName}</div>
                  <div className="tabular-nums text-xs text-slate-500">共 {pages.length} 页</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => singleInputRef.current?.click()}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    更换文件
                  </button>
                  {subMode === 'split' ? (
                    <>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={rangeText}
                          onChange={(e) => setRangeText(e.target.value)}
                          placeholder="如 1-2, 4"
                          aria-label="页码范围"
                          className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={applyRangeSelection}
                          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          按范围勾选
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPages((prev) => prev.map((p) => ({ ...p, selected: true })))}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-100"
                      >
                        全选
                      </button>
                      <button
                        type="button"
                        onClick={() => setPages((prev) => prev.map((p) => ({ ...p, selected: false })))}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-100"
                      >
                        全不选
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => rotateAll(-90)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        全部左旋
                      </button>
                      <button
                        type="button"
                        onClick={() => rotateAll(90)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                        全部右旋
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Page Grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {pages.map((p, idx) => {
                  const totalAngle = normalizeRotation(p.baseRotation + p.rotateDelta);
                  const isLandscape = totalAngle === 90 || totalAngle === 270;
                  return (
                    <div
                      key={p.id}
                      onClick={() => {
                        if (subMode === 'split') {
                          setPages((prev) =>
                            prev.map((item) => (item.id === p.id ? { ...item, selected: !item.selected } : item)),
                          );
                        }
                      }}
                      className={`group flex flex-col items-center rounded-xl border p-3 transition ${
                        subMode === 'split'
                          ? p.selected
                            ? 'cursor-pointer border-blue-500 bg-blue-50/70 ring-1 ring-blue-500/30'
                            : 'cursor-pointer border-slate-200 bg-white hover:border-slate-300'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex h-28 w-full items-center justify-center rounded-lg bg-slate-50">
                        <div
                          className="flex flex-col items-center justify-center rounded border border-slate-300 bg-white shadow-xs transition-transform duration-200"
                          style={{
                            width: isLandscape ? 78 : 58,
                            height: isLandscape ? 58 : 78,
                            transform: `rotate(${p.rotateDelta}deg)`,
                          }}
                        >
                          <span className="tabular-nums text-base font-bold text-slate-800">{p.pageNumber}</span>
                          <span className="text-[10px] text-slate-400">{describePagePaper(p.width, p.height)}</span>
                        </div>
                      </div>

                      <div className="mt-2 flex w-full items-center justify-between text-[11px]">
                        <span className="tabular-nums font-semibold text-slate-700">第 {p.pageNumber} 页</span>
                        {totalAngle !== 0 && (
                          <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] text-blue-700">
                            {totalAngle}°
                          </span>
                        )}
                        {subMode === 'split' && (
                          <span
                            className={`h-4 w-4 rounded border text-center text-[10px] leading-[14px] ${
                              p.selected
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-300 bg-white text-transparent'
                            }`}
                          >
                            ✓
                          </span>
                        )}
                      </div>

                      {subMode === 'rotate' && (
                        <div className="mt-2 flex w-full items-center justify-between gap-1">
                          <button
                            type="button"
                            title="左旋90°"
                            onClick={() => rotatePage(p.id, -90)}
                            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="右旋90°"
                            onClick={() => rotatePage(p.id, 90)}
                            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <RotateCw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="前移"
                            disabled={idx === 0}
                            onClick={() => movePage(idx, -1)}
                            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="后移"
                            disabled={idx === pages.length - 1}
                            onClick={() => movePage(idx, 1)}
                            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="删除该页"
                            disabled={pages.length <= 1}
                            onClick={() => setPages((prev) => prev.filter((item) => item.id !== p.id))}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Action bar */}
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
                {subMode === 'split' ? (
                  <>
                    <button
                      type="button"
                      disabled={busy || selectedPageNumbers.length === 0}
                      onClick={handleExtractSinglePdf}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                    >
                      <Download className="h-4 w-4" />
                      提取为单个 PDF（{selectedPageNumbers.length}页）
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSplitToZip}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
                    >
                      {!isPro && (selectedPageNumbers.length || pages.length) > FREE_LIMITS.pdfSplitZipPages && (
                        <Crown className="h-4 w-4 text-amber-600" />
                      )}
                      每页拆分打包 ZIP
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveRotatedPdf}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Download className="h-4 w-4" />
                    保存旋转与重排结果（{pages.length}页）
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {statusMsg && (
        <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">{statusMsg}</p>
      )}
      {errorMsg && (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{errorMsg}</p>
      )}
    </div>
  );
};
