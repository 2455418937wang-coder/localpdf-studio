export const APP_NAME = 'LocalPDF & Image Studio';
export const APP_SUBTITLE = '本地隐私文档与图像工坊';
export const SITE_URL = 'https://2455418937wang-coder.github.io/localpdf-studio/';
export const MOCARD_URL = 'https://2455418937wang-coder.github.io/mocard/';
export const AIFADIAN_URL = 'https://ifdian.net/item/b330d68c04ca11f2833e525400c8052f';
export const XIANYU_URL = 'https://www.goofish.com/item?id=1110698019365';

export const FREE_LIMITS = {
  watermarkBatchImages: 1,
  watermarkPdfPages: 3,
  pdfMergeFiles: 3,
  pdfSplitZipPages: 5,
  compressorBatchImages: 5,
} as const;

export type ToolId = 'watermark' | 'pdf' | 'compress' | 'idphoto';

export interface ToolMeta {
  id: ToolId;
  shortLabel: string;
  title: string;
  description: string;
}

export const TOOLS: ToolMeta[] = [
  {
    id: 'watermark',
    shortLabel: '防盗水印',
    title: '身份证 / 合同防盗水印',
    description: '斜向平铺防篡改文字水印，同时支持图片与多页 PDF 本地导出。',
  },
  {
    id: 'pdf',
    shortLabel: 'PDF 工具箱',
    title: 'PDF 合并 / 拆分 / 旋转',
    description: '纯前端 pdf-lib 驱动，零上传完成合并、页码提取与单页旋转重排。',
  },
  {
    id: 'compress',
    shortLabel: '图片压缩转换',
    title: '图片批量压缩与格式互转',
    description: '支持 WebP / PNG / JPG 互转、尺寸限制与压缩前后体积实时对比。',
  },
  {
    id: 'idphoto',
    shortLabel: '证件照换底',
    title: '标准证件照换底与冲印排版',
    description: '边缘泛洪抠图保护衣物同色，一键换红/蓝/白底并生成 6 寸冲印排版。',
  },
];

export const WATERMARK_PRESETS = [
  { id: 'idcard', label: '身份证办理', text: '仅供办理业务使用 他用无效' },
  { id: 'rent', label: '租房合同', text: '仅供租房核验使用 复印无效' },
  { id: 'hr', label: '入职存档', text: '仅限入职存档使用 严禁外传' },
  { id: 'bank', label: '银行审批', text: '仅限银行开户审批使用 他用无效' },
  { id: 'license', label: '营业执照', text: '仅供合作资质审查 复印无效' },
] as const;
