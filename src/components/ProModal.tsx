import React, { useState } from 'react';
import {
  Check,
  Crown,
  ExternalLink,
  KeyRound,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { AIFADIAN_URL, XIANYU_URL } from '../lib/constants';
import { isValidLicenseKey, normalizeLicenseKey } from '../lib/license';

interface ProModalProps {
  open: boolean;
  onClose: () => void;
  isPro: boolean;
  licenseKey: string | null;
  reason?: string;
  onActivate: (key: string) => boolean;
  onDeactivate: () => void;
}

const PRO_BENEFITS = [
  '无限批量图片防盗水印（支持一键 ZIP 打包导出）',
  '超长多页 PDF 合同（不限页数）叠加高清防盗水印',
  'PDF 不限文件数合并 + 每页独立拆分为 ZIP 压缩包',
  '图片批量压缩/转换解锁 50+ 张队列与超清保留策略',
  '证件照 6 寸 / 5 寸相纸无水印 300 DPI 冲印排版导出',
  '一次买断 · 零订阅费 · 后续新增本地微工具永久免费更新',
];

export const ProModal: React.FC<ProModalProps> = ({
  open,
  onClose,
  isPro,
  licenseKey,
  reason,
  onActivate,
  onDeactivate,
}) => {
  const [inputKey, setInputKey] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const cleaned = normalizeLicenseKey(inputKey);
    if (!cleaned) {
      setErrorMsg('请输入激活码（格式示例：LPIS-XXXX-XXXX-XXXX）');
      return;
    }
    if (!isValidLicenseKey(cleaned)) {
      setErrorMsg('激活码校验未通过，请核对订单备注中的完整激活码。');
      return;
    }
    const ok = onActivate(cleaned);
    if (ok) {
      setSuccessMsg('已成功解锁 LocalPDF & Image Studio Pro 终身版！');
      setInputKey('');
    } else {
      setErrorMsg('激活失败，请重试。');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-modal-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 px-6 py-5 text-white">
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="absolute top-4 right-4 rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-medium text-amber-300">
            <Crown className="h-3.5 w-3.5" />
            <span>终身买断版 · 无自动续费</span>
          </div>
          <h2 id="pro-modal-title" className="mt-3 text-xl font-bold tracking-tight">
            {isPro ? '您已解锁 Pro 终身专业版' : '升级 Pro，解锁批量与 300 DPI 超清导出'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-300">
            {reason || '基础单文件功能永久免费；升级 Pro 释放批量处理与冲印级排版导出能力。'}
          </p>
        </div>

        <div className="space-y-5 p-6">
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <Sparkles className="h-4 w-4 text-amber-500" />
                Pro 专属权益
              </span>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                依然 100% 本地零上传
              </span>
            </div>
            <ul className="space-y-2">
              {PRO_BENEFITS.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm text-slate-700">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {!isPro ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <a
                  href={AIFADIAN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex flex-col justify-between rounded-xl border border-purple-200 bg-purple-50/70 p-4 transition hover:border-purple-400 hover:bg-purple-50"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-purple-900">爱发电赞助买断</span>
                      <ExternalLink className="h-4 w-4 text-purple-600 transition group-hover:translate-x-0.5" />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-purple-800/80">
                      支持微信 / 支付宝直付，查看爱发电订单详情获取 Pro 激活码。
                    </p>
                  </div>
                  <span className="mt-3 inline-flex items-center justify-center rounded-lg bg-purple-600 px-3 py-2 text-xs font-semibold text-white transition group-hover:bg-purple-700">
                    前往爱发电买断 →
                  </span>
                </a>

                <a
                  href={XIANYU_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex flex-col justify-between rounded-xl border border-amber-200 bg-amber-50/70 p-4 transition hover:border-amber-400 hover:bg-amber-50"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-amber-900">闲鱼担保直拍</span>
                      <ExternalLink className="h-4 w-4 text-amber-600 transition group-hover:translate-x-0.5" />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-amber-900/80">
                      平台担保交易更安心，拍下后通过闲鱼消息发放专属激活码。
                    </p>
                  </div>
                  <span className="mt-3 inline-flex items-center justify-center rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 transition group-hover:bg-amber-400">
                    前往闲鱼担保直拍 →
                  </span>
                </a>
              </div>
              <p className="text-center text-xs text-slate-500">
                具体买断价格以爱发电与闲鱼商品页实时标价为准，无任何隐藏订阅费。
              </p>

              <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 p-4">
                <label
                  htmlFor="license-input"
                  className="flex items-center gap-1.5 text-sm font-semibold text-slate-900"
                >
                  <KeyRound className="h-4 w-4 text-blue-600" />
                  已购买？输入激活码本地解锁
                </label>
                <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    id="license-input"
                    type="text"
                    value={inputKey}
                    onChange={(e) => setInputKey(e.target.value)}
                    placeholder="LPIS-XXXX-XXXX-XXXX"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase tracking-wider text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                  >
                    验证并激活
                  </button>
                </div>
                {errorMsg && <p className="mt-2 text-xs font-medium text-red-600">{errorMsg}</p>}
                {successMsg && <p className="mt-2 text-xs font-medium text-emerald-600">{successMsg}</p>}
              </form>
            </>
          ) : (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                <span>当前浏览器已激活 Pro 授权</span>
              </div>
              {licenseKey && (
                <p className="mt-2 font-mono text-xs text-emerald-800">
                  激活码：{licenseKey.slice(0, 9)}-****-{licenseKey.slice(-4)}
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-emerald-700">授权仅保存在本机 localStorage，不联网上报。</span>
                <button
                  type="button"
                  onClick={onDeactivate}
                  className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100"
                >
                  移除本机授权
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
