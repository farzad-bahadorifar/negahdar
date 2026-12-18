import { Capacitor } from '@capacitor/core';
import { fa } from './numbers';
import { PdfReportModel } from './pdf-report-model';

const PAGE_W = 1654;
const PAGE_H = 2339;
const MARGIN = 88;
const CONTENT_W = PAGE_W - MARGIN * 2;
const MAX_Y = PAGE_H - 110;
const RIGHT_X = PAGE_W - MARGIN;
const LEFT_X = MARGIN;

const COLOR_BG = '#ffffff';
const COLOR_TEAL = '#0f766e';
const COLOR_TEAL_DARK = '#114745';
const COLOR_SOFT = '#e1f4ef';
const COLOR_SURFACE = '#f4f7f8';
const COLOR_EDGE = '#d8e3e7';
const COLOR_INK = '#172e37';
const COLOR_MUTED = '#586d79';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src || typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 8,
): string[] {
  if (!text.trim()) return [];
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
        if (lines.length >= maxLines) break;
      }
    }
    if (lines.length < maxLines) lines.push(current);
    if (lines.length >= maxLines) break;
  }
  return lines.slice(0, maxLines);
}

class ReportPager {
  pages: HTMLCanvasElement[] = [];
  ctx!: CanvasRenderingContext2D;
  y = MARGIN;

  constructor() {
    this.newPage();
  }

  newPage() {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('ساخت بوم گزارش ممکن نیست');
    ctx.fillStyle = COLOR_BG;
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    ctx.direction = 'rtl';
    ctx.textBaseline = 'top';
    this.pages.push(canvas);
    this.ctx = ctx;
    this.y = MARGIN;
  }

  ensureSpace(neededHeight: number) {
    if (this.y + neededHeight > MAX_Y && this.y > MARGIN + 20) {
      this.newPage();
    }
  }

  finalizeFooters(model: PdfReportModel) {
    const total = this.pages.length;
    for (let i = 0; i < total; i++) {
      const ctx = this.pages[i].getContext('2d')!;
      ctx.save();
      ctx.strokeStyle = COLOR_EDGE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(LEFT_X, PAGE_H - 78);
      ctx.lineTo(RIGHT_X, PAGE_H - 78);
      ctx.stroke();

      ctx.font = '500 22px Vazirmatn, sans-serif';
      ctx.fillStyle = COLOR_MUTED;
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillText(`نگهدار · ${model.assetName}`, RIGHT_X, PAGE_H - 60);
      ctx.textAlign = 'left';
      ctx.fillText(`صفحه ${fa(i + 1)} از ${fa(total)}`, LEFT_X, PAGE_H - 60);
      ctx.restore();
    }
  }
}

function drawSectionHeading(pager: ReportPager, title: string) {
  pager.ensureSpace(74);
  const ctx = pager.ctx;
  ctx.save();
  ctx.font = '800 30px Vazirmatn, sans-serif';
  ctx.fillStyle = COLOR_TEAL;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillText(title, RIGHT_X, pager.y);
  ctx.strokeStyle = COLOR_SOFT;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(LEFT_X, pager.y + 44);
  ctx.lineTo(RIGHT_X, pager.y + 44);
  ctx.stroke();
  ctx.restore();
  pager.y += 62;
}

export async function exportAssetLogbookPdf(model: PdfReportModel): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts) {
    await Promise.all([
      document.fonts.load('400 26px Vazirmatn'),
      document.fonts.load('700 34px Vazirmatn'),
      document.fonts.ready,
    ]);
  }

  const [{ jsPDF }, logoImg, assetImg] = await Promise.all([
    import('jspdf'),
    loadImage('icons/icon-192.png'),
    loadImage(model.photoDataUrl),
  ]);

  const pager = new ReportPager();
  const drawHeader = () => {
    const ctx = pager.ctx;
    const headerH = model.warranty ? 268 : 220;
    const grad = ctx.createLinearGradient(LEFT_X, pager.y, RIGHT_X, pager.y + headerH);
    grad.addColorStop(0, COLOR_TEAL_DARK);
    grad.addColorStop(1, COLOR_TEAL);
    ctx.fillStyle = grad;
    roundRect(ctx, MARGIN, pager.y, CONTENT_W, headerH, 26);
    ctx.fill();

    // Right side (RTL start): App logo + Title + Asset Name
    const logoSize = 82;
    const logoX = RIGHT_X - 32 - logoSize;
    const logoY = pager.y + 28;
    if (logoImg) {
      ctx.save();
      roundRect(ctx, logoX, logoY, logoSize, logoSize, 20);
      ctx.clip();
      ctx.drawImage(logoImg, logoX, logoY, logoSize, logoSize);
      ctx.restore();
    }

    const textRight = logoImg ? logoX - 24 : RIGHT_X - 32;
    ctx.fillStyle = '#d4f3ec';
    ctx.font = '600 24px Vazirmatn, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(model.appTitle, textRight, pager.y + 28);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 40px Vazirmatn, sans-serif';
    ctx.fillText(model.assetName, textRight, pager.y + 66);

    ctx.font = '500 24px Vazirmatn, sans-serif';
    ctx.fillStyle = '#eafaf6';
    const metaLine = `${model.categoryLabel}  ·  کارکرد: ${model.usageText}  ·  تاریخ گزارش: ${model.reportDateFa}`;
    ctx.fillText(metaLine, textRight, pager.y + 128);

    ctx.fillStyle = '#cdece4';
    ctx.font = '500 22px Vazirmatn, sans-serif';
    ctx.fillText(`بازهٔ گزارش: ${model.periodLabel}`, textRight, pager.y + 168);

    if (model.warranty) {
      const wParts = [
        model.warranty.purchaseDateFa ? `خرید: ${model.warranty.purchaseDateFa}` : '',
        model.warranty.warrantyUntilFa ? `پایان گارانتی: ${model.warranty.warrantyUntilFa}` : '',
        model.warranty.provider ? `شرکت: ${model.warranty.provider}` : '',
        model.warranty.statusLabel ?? '',
      ].filter(Boolean);
      ctx.fillText(wParts.join('  ·  '), RIGHT_X - 32, pager.y + 214);
    }

    // Left side (RTL end): Optional Asset Photo thumbnail
    if (assetImg) {
      const box = 152;
      const imgX = LEFT_X + 28;
      const imgY = pager.y + 28;
      ctx.save();
      roundRect(ctx, imgX, imgY, box, box, 22);
      ctx.clip();
      ctx.drawImage(assetImg, imgX, imgY, box, box);
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 3;
      roundRect(ctx, imgX, imgY, box, box, 22);
      ctx.stroke();
    }

    pager.y += headerH + 28;
  };

  const drawFinancialSummary = () => {
    pager.ensureSpace(150);
    const ctx = pager.ctx;
    const gap = 20;
    const cardW = (CONTENT_W - gap * 2) / 3;
    const cardH = 122;
    const cards = [
      { label: `جمع کل (${model.totals.countFa})`, value: model.totals.totalFa, highlight: true },
      { label: 'هزینه قطعات', value: model.totals.partsFa, highlight: false },
      { label: 'اجرت و کار', value: model.totals.laborFa, highlight: false },
    ];

    for (let i = 0; i < cards.length; i++) {
      // RTL order: first card on the right!
      const x = RIGHT_X - cardW - i * (cardW + gap);
      const c = cards[i];
      ctx.fillStyle = c.highlight ? COLOR_SOFT : COLOR_SURFACE;
      roundRect(ctx, x, pager.y, cardW, cardH, 20);
      ctx.fill();
      ctx.strokeStyle = COLOR_EDGE;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'right';
      ctx.fillStyle = COLOR_MUTED;
      ctx.font = '600 22px Vazirmatn, sans-serif';
      ctx.fillText(c.label, x + cardW - 24, pager.y + 22);

      ctx.fillStyle = c.highlight ? COLOR_TEAL : COLOR_INK;
      ctx.font = '800 30px Vazirmatn, sans-serif';
      ctx.fillText(c.value, x + cardW - 24, pager.y + 62);
    }

    pager.y += cardH + 34;
  };

  const drawSpecsAndParts = () => {
    if (!model.specs.length && !model.parts.length) return;
    drawSectionHeading(pager, 'دفترچه و قطعات');
    const ctx = pager.ctx;

    if (model.specs.length) {
      for (const spec of model.specs) {
        pager.ensureSpace(64);
        ctx.fillStyle = COLOR_SURFACE;
        roundRect(ctx, MARGIN, pager.y, CONTENT_W, 54, 14);
        ctx.fill();

        ctx.font = '600 23px Vazirmatn, sans-serif';
        ctx.fillStyle = COLOR_MUTED;
        ctx.textAlign = 'right';
        ctx.fillText(spec.key, RIGHT_X - 24, pager.y + 13);

        ctx.font = '700 24px Vazirmatn, sans-serif';
        ctx.fillStyle = COLOR_INK;
        ctx.textAlign = 'left';
        ctx.fillText(spec.value, LEFT_X + 24, pager.y + 13);
        pager.y += 64;
      }
      pager.y += 12;
    }

    if (model.parts.length) {
      pager.ensureSpace(120);
      ctx.font = '700 25px Vazirmatn, sans-serif';
      ctx.fillStyle = COLOR_INK;
      ctx.textAlign = 'right';
      ctx.fillText('قطعات تأییدشده برای خرید بعدی', RIGHT_X, pager.y);
      pager.y += 42;

      // Table Header
      ctx.fillStyle = COLOR_SOFT;
      roundRect(ctx, MARGIN, pager.y, CONTENT_W, 52, 12);
      ctx.fill();
      ctx.fillStyle = COLOR_TEAL;
      ctx.font = '700 22px Vazirmatn, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('نام قطعه', RIGHT_X - 20, pager.y + 13);
      ctx.fillText('برند', RIGHT_X - 420, pager.y + 13);
      ctx.fillText('کد قطعه', RIGHT_X - 720, pager.y + 13);
      ctx.fillText('یادداشت', RIGHT_X - 1030, pager.y + 13);
      pager.y += 60;

      for (const p of model.parts) {
        pager.ensureSpace(64);
        ctx.fillStyle = COLOR_SURFACE;
        roundRect(ctx, MARGIN, pager.y, CONTENT_W, 52, 12);
        ctx.fill();

        ctx.font = '600 22px Vazirmatn, sans-serif';
        ctx.fillStyle = COLOR_INK;
        ctx.textAlign = 'right';
        ctx.fillText(p.name || '—', RIGHT_X - 20, pager.y + 13, 380);
        ctx.fillStyle = COLOR_MUTED;
        ctx.fillText(p.brand || '—', RIGHT_X - 420, pager.y + 13, 280);

        ctx.save();
        ctx.direction = 'ltr';
        ctx.textAlign = 'left';
        ctx.font = '600 21px monospace';
        ctx.fillStyle = COLOR_TEAL;
        ctx.fillText(p.partCode || '—', RIGHT_X - 1000, pager.y + 14, 280);
        ctx.restore();

        ctx.font = '500 21px Vazirmatn, sans-serif';
        ctx.fillStyle = COLOR_MUTED;
        ctx.textAlign = 'right';
        ctx.fillText(p.note || '—', RIGHT_X - 1030, pager.y + 13, 420);
        pager.y += 60;
      }
      pager.y += 18;
    }
  };

  const drawLogs = () => {
    drawSectionHeading(pager, 'تاریخچهٔ سرویس‌ها و تعمیرات');
    const ctx = pager.ctx;

    if (!model.logs.length) {
      pager.ensureSpace(90);
      ctx.fillStyle = COLOR_SURFACE;
      roundRect(ctx, MARGIN, pager.y, CONTENT_W, 74, 16);
      ctx.fill();
      ctx.fillStyle = COLOR_MUTED;
      ctx.font = '500 24px Vazirmatn, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('سرویسی در این بازهٔ زمانی ثبت نشده است.', PAGE_W / 2, pager.y + 22);
      pager.y += 90;
      return;
    }

    for (const row of model.logs) {
      ctx.font = '500 22px Vazirmatn, sans-serif';
      const noteLines = row.notes ? wrapText(ctx, row.notes, CONTENT_W - 48, 5) : [];
      const subParts = [
        row.usageText ? `کارکرد: ${row.usageText}` : '',
        row.ruleNames.length ? `موارد: ${row.ruleNames.join('، ')}` : '',
      ].filter(Boolean);

      let cardH = 88;
      if (subParts.length) cardH += 36;
      if (row.hasCost) cardH += 40;
      if (row.metaLine) cardH += 36;
      if (noteLines.length) cardH += noteLines.length * 32 + 12;

      pager.ensureSpace(cardH + 18);

      ctx.fillStyle = COLOR_SURFACE;
      roundRect(ctx, MARGIN, pager.y, CONTENT_W, cardH, 18);
      ctx.fill();
      ctx.strokeStyle = COLOR_EDGE;
      ctx.lineWidth = 2;
      ctx.stroke();

      let y = pager.y + 22;

      // Title + Jalali date
      ctx.font = '800 26px Vazirmatn, sans-serif';
      ctx.fillStyle = COLOR_INK;
      ctx.textAlign = 'right';
      ctx.fillText(row.title, RIGHT_X - 24, y, CONTENT_W - 280);

      ctx.font = '600 22px Vazirmatn, sans-serif';
      ctx.fillStyle = COLOR_TEAL;
      ctx.textAlign = 'left';
      ctx.fillText(row.dateFa, LEFT_X + 24, y + 3);
      y += 42;

      if (subParts.length) {
        ctx.font = '500 22px Vazirmatn, sans-serif';
        ctx.fillStyle = COLOR_MUTED;
        ctx.textAlign = 'right';
        ctx.fillText(subParts.join('  ·  '), RIGHT_X - 24, y, CONTENT_W - 48);
        y += 36;
      }

      if (row.hasCost) {
        ctx.font = '700 23px Vazirmatn, sans-serif';
        ctx.fillStyle = COLOR_INK;
        ctx.textAlign = 'right';
        const costLine = `قطعات: ${row.partsCostFa}  ·  اجرت: ${row.laborCostFa}  ·  جمع کل: ${row.totalCostFa}`;
        ctx.fillText(costLine, RIGHT_X - 24, y, CONTENT_W - 48);
        y += 40;
      }

      if (row.metaLine) {
        ctx.font = '500 21px Vazirmatn, sans-serif';
        ctx.fillStyle = COLOR_MUTED;
        ctx.textAlign = 'right';
        ctx.fillText(row.metaLine, RIGHT_X - 24, y, CONTENT_W - 48);
        y += 36;
      }

      if (noteLines.length) {
        ctx.font = '400 22px Vazirmatn, sans-serif';
        ctx.fillStyle = COLOR_INK;
        ctx.textAlign = 'right';
        for (const line of noteLines) {
          ctx.fillText(line, RIGHT_X - 24, y, CONTENT_W - 48);
          y += 32;
        }
      }

      pager.y += cardH + 18;
    }
  };

  drawHeader();
  drawFinancialSummary();
  drawSpecsAndParts();
  drawLogs();
  pager.finalizeFooters(model);

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  for (let i = 0; i < pager.pages.length; i++) {
    if (i > 0) pdf.addPage();
    const imgData = pager.pages[i].toDataURL('image/jpeg', 0.9);
    pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  }

  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const base64 = pdf.output('datauristring').split(',')[1];
    const { uri } = await Filesystem.writeFile({
      path: model.filename,
      directory: Directory.Cache,
      data: base64,
    });
    await Share.share({
      title: model.appTitle,
      text: `دفترچه سرویس ${model.assetName}`,
      files: [uri],
    });
    return;
  }

  pdf.save(model.filename);
}
