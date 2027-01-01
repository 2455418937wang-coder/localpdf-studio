import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App';
import { AIFADIAN_URL, MOCARD_URL, XIANYU_URL } from './lib/constants';
import { clearLicense, generateLicenseKey } from './lib/license';

describe('LocalPDF & Image Studio App', () => {
  beforeEach(() => {
    clearLicense();
  });

  it('renders watermark tool by default and switches cleanly across all 4 tools', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: '身份证 / 合同防盗水印' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'PDF 工具箱' }));
    expect(screen.getByRole('heading', { name: 'PDF 合并 / 拆分 / 旋转' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '图片压缩转换' }));
    expect(screen.getByRole('heading', { name: '图片批量压缩与格式互转' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '证件照换底' }));
    expect(screen.getByRole('heading', { name: '标准证件照换底与冲印排版' })).toBeInTheDocument();
  });

  it('includes MoCard mutual backlink and monetization links', () => {
    render(<App />);
    const moCardLink = screen.getByRole('link', { name: /MoCard/i });
    expect(moCardLink).toHaveAttribute('href', MOCARD_URL);

    const footerAifadian = screen.getByRole('link', { name: '爱发电买断 Pro' });
    expect(footerAifadian).toHaveAttribute('href', AIFADIAN_URL);

    const footerXianyu = screen.getByRole('link', { name: '闲鱼担保直拍' });
    expect(footerXianyu).toHaveAttribute('href', XIANYU_URL);
  });

  it('opens Pro modal, rejects bad license key, and unlocks valid key', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '升级 Pro' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    const input = screen.getByPlaceholderText('LPIS-XXXX-XXXX-XXXX');
    fireEvent.change(input, { target: { value: 'LPIS-FAKE-CODE-1234' } });
    fireEvent.click(screen.getByRole('button', { name: '验证并激活' }));
    expect(screen.getByText(/校验未通过/)).toBeInTheDocument();

    const validKey = generateLicenseKey('UNIT-TEST-01');
    fireEvent.change(input, { target: { value: validKey } });
    fireEvent.click(screen.getByRole('button', { name: '验证并激活' }));
    expect(screen.getByText(/已激活 Pro 授权/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pro 已激活' })).toBeInTheDocument();
  });
});
