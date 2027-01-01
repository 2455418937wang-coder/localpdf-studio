/**
 * Generates synthetic, clearly labeled demo images locally in the browser
 * so first-time users can test every tool in 1 click without searching for files.
 */

export async function createSampleIdCardBlob(): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 608;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建示例画布');

  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, '#EEF5FF');
  grad.addColorStop(0.5, '#F8FAFC');
  grad.addColorStop(1, '#E6EFFB');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#93C5FD';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

  // Subtle decorative arcs
  ctx.strokeStyle = 'rgba(59,130,246,0.12)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i += 1) {
    ctx.beginPath();
    ctx.arc(820, 120, 80 + i * 38, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#1E3A8A';
  ctx.font = 'bold 28px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('示例证件样张（虚构信息 · 仅供水印演示）', 58, 86);

  const fields = [
    ['姓　名', '张示例'],
    ['性　别', '男　民 族：汉'],
    ['出　生', '1996 年 05 月 20 日'],
    ['住　址', '示范市高新园区隐私大道 100 号 8 栋 808 室'],
    ['公民身份号码', '000000 19960520 000X'],
  ];

  fields.forEach(([k, v], idx) => {
    const y = 178 + idx * 72;
    ctx.fillStyle = '#2563EB';
    ctx.font = '600 22px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(k, 58, y);

    ctx.fillStyle = '#0F172A';
    ctx.font = idx === 4 ? 'bold 28px monospace' : '500 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(v, idx === 4 ? 228 : 168, y);
  });

  // Synthetic avatar card on right
  ctx.fillStyle = '#DBEAFE';
  ctx.fillRect(665, 155, 225, 290);
  ctx.strokeStyle = '#93C5FD';
  ctx.lineWidth = 2;
  ctx.strokeRect(665, 155, 225, 290);

  // Silhouette portrait
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(777, 260, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(777, 398, 84, 72, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#64748B';
  ctx.font = '18px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('LOCAL SAMPLE', 710, 480);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('生成示例证件失败');
  return blob;
}

export async function createSamplePortraitBlob(): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 800;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建示例人像画布');

  // Uniform off-white studio backdrop (great for testing flood-fill replacement)
  ctx.fillStyle = '#F4F6F9';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Shoulders & blazer (wrapped tightly behind neck so white shirt sits cleanly inside)
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.moveTo(64, 800);
  ctx.quadraticCurveTo(92, 548, 250, 520);
  ctx.lineTo(350, 520);
  ctx.quadraticCurveTo(508, 548, 536, 800);
  ctx.closePath();
  ctx.fill();

  // Neck
  ctx.fillStyle = '#F0C7A8';
  ctx.fillRect(256, 442, 88, 108);

  // Inner white dress shirt V-panel (fully enclosed by blazer lapels & neck, testing interior-white preservation!)
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(256, 542);
  ctx.lineTo(344, 542);
  ctx.lineTo(300, 710);
  ctx.closePath();
  ctx.fill();

  // Dark blazer tie accent
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(288, 558);
  ctx.lineTo(312, 558);
  ctx.lineTo(300, 702);
  ctx.closePath();
  ctx.fill();

  // Hair back
  ctx.fillStyle = '#27272A';
  ctx.beginPath();
  ctx.ellipse(300, 290, 128, 152, 0, 0, Math.PI * 2);
  ctx.fill();

  // Face
  ctx.fillStyle = '#F3CFB3';
  ctx.beginPath();
  ctx.ellipse(300, 325, 102, 132, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ears
  ctx.fillStyle = '#EAC0A1';
  ctx.beginPath();
  ctx.ellipse(196, 332, 14, 26, 0, 0, Math.PI * 2);
  ctx.ellipse(404, 332, 14, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair top bangs
  ctx.fillStyle = '#18181B';
  ctx.beginPath();
  ctx.ellipse(300, 212, 118, 68, -0.04, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(192, 240);
  ctx.quadraticCurveTo(260, 185, 360, 215);
  ctx.quadraticCurveTo(405, 228, 412, 285);
  ctx.quadraticCurveTo(422, 165, 300, 142);
  ctx.quadraticCurveTo(175, 155, 192, 240);
  ctx.closePath();
  ctx.fill();

  // Brows
  ctx.strokeStyle = '#27272A';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(240, 298);
  ctx.quadraticCurveTo(258, 290, 276, 297);
  ctx.moveTo(324, 297);
  ctx.quadraticCurveTo(342, 290, 360, 298);
  ctx.stroke();

  // Eyes
  ctx.fillStyle = '#18181B';
  ctx.beginPath();
  ctx.ellipse(258, 326, 10, 7, 0, 0, Math.PI * 2);
  ctx.ellipse(342, 326, 10, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle nose & smile
  ctx.strokeStyle = '#D49E7D';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(300, 336);
  ctx.lineTo(295, 375);
  ctx.lineTo(306, 377);
  ctx.stroke();

  ctx.strokeStyle = '#B86B5D';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(300, 396, 26, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('生成示例人像失败');
  return blob;
}

export async function createSampleHighResPhotoBlob(): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 1920;
  canvas.height = 1280;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建示例高清图');

  const sky = ctx.createLinearGradient(0, 0, 0, 860);
  sky.addColorStop(0, '#0F172A');
  sky.addColorStop(0.55, '#1D4ED8');
  sky.addColorStop(1, '#93C5FD');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1920, 1280);

  // Sun
  const sun = ctx.createRadialGradient(1420, 360, 20, 1420, 360, 220);
  sun.addColorStop(0, '#FEF08A');
  sun.addColorStop(0.4, 'rgba(254, 240, 138, 0.5)');
  sun.addColorStop(1, 'rgba(254, 240, 138, 0)');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(1420, 360, 220, 0, Math.PI * 2);
  ctx.fill();

  // Layered mountains
  const layers = [
    { color: '#1E3A8A', y: 740, amp: 140, freq: 0.0028 },
    { color: '#1E293B', y: 880, amp: 110, freq: 0.0041 },
    { color: '#0F172A', y: 1020, amp: 70, freq: 0.0055 },
  ];
  for (const l of layers) {
    ctx.fillStyle = l.color;
    ctx.beginPath();
    ctx.moveTo(0, 1280);
    for (let x = 0; x <= 1920; x += 24) {
      const y = l.y + Math.sin(x * l.freq) * l.amp + Math.cos(x * l.freq * 1.9) * (l.amp * 0.4);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(1920, 1280);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = 'bold 56px "Inter", "PingFang SC", sans-serif';
  ctx.fillText('LOCAL SAMPLE · 1920×1280 PNG', 96, 150);
  ctx.fillStyle = 'rgba(226,232,240,0.85)';
  ctx.font = '32px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('用于演示 WebP / JPG / PNG 批量压缩与尺寸缩放', 96, 210);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('生成示例高清图失败');
  return blob;
}
