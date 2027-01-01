import React, { useState } from 'react';
import {
  Check,
  Crown,
  ExternalLink,
  FileText,
  ImageDown,
  Lock,
  ShieldCheck,
  UserCheck,
  WifiOff,
  Zap,
} from 'lucide-react';
import { CompressorTool } from './components/CompressorTool';
import { IdPhotoTool } from './components/IdPhotoTool';
import { PdfTool } from './components/PdfTool';
import { ProModal } from './components/ProModal';
import { WatermarkTool } from './components/WatermarkTool';
import {
  AIFADIAN_URL,
  APP_NAME,
  APP_SUBTITLE,
  MOCARD_URL,
  TOOLS,
  XIANYU_URL,
  type ToolId,
} from './lib/constants';
import { clearLicense, loadSavedLicense, saveLicense } from './lib/license';

const TOOL_ICONS: Record<ToolId, React.ComponentType<{ className?: string }>> = {
  watermark: ShieldCheck,
  pdf: FileText,
  compress: ImageDown,
  idphoto: UserCheck,
};

const COMPARE_ROWS = [
  { feature: '处理方式与隐私保护', free: '100% 本地零上传', pro: '100% 本地零上传' },
  { feature: '身份证/合同防盗水印', free: '单张图片 / ≤3 页 PDF', pro: '无限批量 ZIP / 不限页数 PDF' },
  { feature: 'PDF 合并 / 拆分 / 旋转', free: '≤3 份合并 / ≤5 页拆分 ZIP', pro: '不限文件数与页数' },
  { feature: '图片批量压缩与格式互转', free: '单批 ≤5 张打包 ZIP', pro: '50+ 张批量队列导出' },
  { feature: '证件照换底与冲印排版', free: '单张标准尺寸下载', pro: '无水印 300 DPI 6寸/5寸排版' },
];

const FAQS = [
  {
    q: '我的身份证照片和合同 PDF 真的不会上传到任何服务器吗？',
    a: '是的。本站托管在纯静态 GitHub Pages 上，根本没有接收文件的后端服务器。所有图片水印、抠图换底、压缩转换与 pdf-lib 文档处理均在您浏览器内存中运行。您可以打开浏览器 F12 → Network（网络）面板亲自验证，甚至在断网后依然可用。',
  },
  {
    q: '给 PDF 合同加中文水印为什么不会乱码或丢失文字？',
    a: '常规纯前端 PDF 工具直接写中文字体需要下载数 MB 的字库且容易失败。本站采用高分辨率 Canvas 原生渲染透明斜向平铺水印图层，再通过 pdf-lib 无损叠加到每一页上，既零外链下载，又支持任意中文、数字与换行。',
  },
  {
    q: '证件照换底色为什么不会把我的白衬衫也抠掉？',
    a: '算法采用“边缘连通泛洪填充（BFS Flood-Fill）”而非全局颜色替换，仅从图像顶部与左右边缘向外围相似背景扩展，配合边缘羽化过渡，从而有效保留衣服、牙齿、高光等内部同色区域。',
  },
  {
    q: 'Pro 终身买断版怎么购买和激活？',
    a: '点击右上角“升级 Pro”即可选择爱发电赞助买断或闲鱼担保直拍，拍下后获取专属激活码（LPIS-XXXX-XXXX-XXXX），在弹窗内输入即可永久解锁当前浏览器。一次性买断，无自动续费。',
  },
];

export const App: React.FC = () => {
  const [activeTool, setActiveTool] = useState<ToolId>('watermark');
  const [licenseKey, setLicenseKey] = useState<string | null>(() => loadSavedLicense());
  const [proModalOpen, setProModalOpen] = useState(false);
  const [proReason, setProReason] = useState<string | undefined>(undefined);

  const isPro = Boolean(licenseKey);
  const currentMeta = TOOLS.find((t) => t.id === activeTool) ?? TOOLS[0];

  const handleRequirePro = (reason: string) => {
    setProReason(reason);
    setProModalOpen(true);
  };

  const handleActivate = (key: string): boolean => {
    if (!saveLicense(key)) return false;
    setLicenseKey(key);
    return true;
  };

  const handleDeactivate = () => {
    clearLicense();
    setLicenseKey(null);
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-tight text-slate-900">{APP_NAME}</div>
              <div className="text-[11px] font-medium text-slate-500">{APP_SUBTITLE}</div>
            </div>
          </div>

          <nav aria-label="主工具切换" className="order-3 grid w-full grid-cols-2 gap-1.5 sm:flex sm:flex-wrap md:order-2 md:w-auto">
            {TOOLS.map((tool) => {
              const Icon = TOOL_ICONS[tool.id];
              const active = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setActiveTool(tool.id)}
                  className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100/70 text-slate-600 hover:bg-slate-100 hover:text-slate-900 sm:bg-transparent'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tool.shortLabel}</span>
                </button>
              );
            })}
          </nav>

          <div className="order-2 flex items-center gap-2 md:order-3">
            <span className="hidden items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 xl:inline-flex">
              <Lock className="h-3 w-3" />
              零上传 · 本地运行
            </span>
            <button
              type="button"
              onClick={() => {
                setProReason(undefined);
                setProModalOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                isPro
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-amber-400 text-slate-950 shadow-xs hover:bg-amber-300'
              }`}
            >
              <Crown className="h-3.5 w-3.5" />
              {isPro ? 'Pro 已激活' : '升级 Pro'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        {/* Compact Tool Header */}
        <div className="mb-6 flex flex-col justify-between gap-3 md:flex-row md:items-end">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              100% 浏览器本地处理 · 文件永不上传云端 · 断网可用
            </div>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {currentMeta.title}
            </h1>
            <p className="mt-1 text-sm text-slate-600">{currentMeta.description}</p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
              <WifiOff className="h-3.5 w-3.5 text-slate-400" />
              无后端服务器
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
              <Zap className="h-3.5 w-3.5 text-blue-500" />
              秒开即用 · 免登录
            </span>
          </div>
        </div>

        {/* Active Tool Workspace */}
        {activeTool === 'watermark' && (
          <WatermarkTool isPro={isPro} onRequirePro={handleRequirePro} />
        )}
        {activeTool === 'pdf' && <PdfTool isPro={isPro} onRequirePro={handleRequirePro} />}
        {activeTool === 'compress' && (
          <CompressorTool isPro={isPro} onRequirePro={handleRequirePro} />
        )}
        {activeTool === 'idphoto' && <IdPhotoTool isPro={isPro} onRequirePro={handleRequirePro} />}

        {/* Value Props */}
        <section className="mt-12 grid gap-4 md:grid-cols-3">
          {[
            {
              icon: Lock,
              title: '敏感文件零泄露风险',
              desc: '身份证、银行流水、商业合同、证件照全程只在您本机浏览器内存中计算，关闭网页即彻底释放，无任何云端留存。',
            },
            {
              icon: Zap,
              title: '免安装 · 无广告 · 无排队',
              desc: '不用下载几十兆软件或担心在线工具限速排队，原生 Canvas 与 pdf-lib 本地加速，大文件也能毫秒级响应。',
            },
            {
              icon: Crown,
              title: '免费版够用 · Pro 一次买断',
              desc: '单文件日常需求永久免费；需要多图批量、长 PDF 水印、300 DPI 6寸证件照排版时，爱发电 / 闲鱼一次买断无订阅。',
            },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-900">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="mt-3 text-base font-bold text-slate-900">{title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{desc}</p>
            </div>
          ))}
        </section>

        {/* Free vs Pro Matrix */}
        <section className="mt-10 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">免费基础版 vs Pro 终身买断版</h2>
              <p className="text-xs text-slate-500">透明对比，零隐藏扣费，按需选择。</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setProReason(undefined);
                setProModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              <Crown className="h-3.5 w-3.5 text-amber-400" />
              查看 Pro 买断通道
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-6 py-3">功能模块</th>
                  <th className="px-6 py-3">免费基础版（¥0）</th>
                  <th className="px-6 py-3 text-blue-700">Pro 终身专业版（一次买断）</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {COMPARE_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <td className="px-6 py-3.5 font-medium text-slate-900">{row.feature}</td>
                    <td className="px-6 py-3.5 text-slate-600">{row.free}</td>
                    <td className="px-6 py-3.5 font-semibold text-slate-900">
                      <span className="inline-flex items-center gap-1.5">
                        <Check className="h-4 w-4 text-emerald-600" />
                        {row.pro}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* FAQ */}
        <section className="mt-10">
          <h2 className="mb-4 text-lg font-bold text-slate-900">常见问题</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {FAQS.map((item) => (
              <details
                key={item.q}
                className="group rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xs"
              >
                <summary className="cursor-pointer list-none text-sm font-semibold text-slate-900 marker:hidden">
                  {item.q}
                </summary>
                <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      {/* Footer with MoCard Mutual Link & Direct Monetization */}
      <footer className="mt-12 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-blue-600" />
              <span>{APP_NAME}</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              100% 浏览器端本地处理 · 零服务器留存 · 欢迎按 Ctrl+D 收藏备用。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
            <a
              href={MOCARD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-blue-800 transition hover:border-blue-400 hover:bg-blue-50"
            >
              <span>姊妹工具：MoCard 极简数字名片</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href={AIFADIAN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-slate-200 px-3 py-2 text-slate-700 transition hover:bg-slate-50"
            >
              爱发电买断 Pro
            </a>
            <a
              href={XIANYU_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-slate-200 px-3 py-2 text-slate-700 transition hover:bg-slate-50"
            >
              闲鱼担保直拍
            </a>
          </div>
        </div>
      </footer>

      <ProModal
        open={proModalOpen}
        onClose={() => setProModalOpen(false)}
        isPro={isPro}
        licenseKey={licenseKey}
        reason={proReason}
        onActivate={handleActivate}
        onDeactivate={handleDeactivate}
      />
    </div>
  );
};

export default App;
