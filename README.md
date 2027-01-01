# LocalPDF & Image Studio

**100% 浏览器本地隐私免上传微工具站** — 零服务器成本（托管于 GitHub Pages），所有敏感证件、PDF 合同与图片处理均在用户浏览器内存中完成，断网可用。

- **线上访问地址**：https://2455418937wang-coder.github.io/localpdf-studio/
- **姊妹产品（互相导流）**：[MoCard — 极简数字名片](https://2455418937wang-coder.github.io/mocard/)
- **Pro 买断通道**：
  - [爱发电直达买断](https://ifdian.net/item/b330d68c04ca11f2833e525400c8052f)
  - [闲鱼担保直拍](https://www.goofish.com/item?id=1110698019365)

## 核心功能

1. **身份证 / 合同防盗水印**：自定义斜向交错平铺文字水印，内置 5 大合规场景预设与当日日期戳，同时支持高清图片（单张/批量 ZIP）与多页 PDF 合同（原生中文 Canvas 图层叠加）本地导出。
2. **PDF 合并 / 拆分 / 旋转**：纯前端 `pdf-lib` 驱动，支持多文件排序合并、页码范围提取（如 `1-3, 5`）、按页拆分为 ZIP、单页/全局 90° 旋转与重排删除。
3. **图片批量压缩与格式互转**：支持 WebP / JPG / PNG 互转、画质滑块、最大边长等比缩放、透明背景转 JPG 填充色、前后对比滑块预览与批量 ZIP 下载。
4. **标准证件照换底色与排版导出**：基于边缘连通泛洪算法（BFS Flood-Fill）与边缘羽化替换背景，避免误抠白色衣物；内置 1寸 / 小1寸 / 大1寸 / 2寸 / 护照小2寸 / 社保尺寸（300 DPI），并支持 6 寸 / 5 寸相纸自动排版导出。

## 本地开发与验证

```bash
npm install
npm test            # 运行 Vitest 单元与组件测试
npm run build       # TypeScript 检查 + Vite 生产构建
npm run verify:e2e  # Playwright 无报错全流程端到端验证
```

## Pro 激活码签发（店主侧）

```bash
node scripts/generate-license.mjs <订单号>
```
