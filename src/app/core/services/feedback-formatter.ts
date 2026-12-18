import { APP_CONFIG } from '../config/app.config';
import { SCHEMA_VERSION } from '../models/schema.models';

export type FeedbackMode = 'template_request' | 'bug' | 'feedback';
export type TemplateUsageOption = 'none' | 'km' | 'hours' | 'unsure';

export interface FeedbackSubmission {
  mode: FeedbackMode;
  title?: string;
  assetCategoryName?: string;
  usageCalculation?: TemplateUsageOption;
  suggestedServices?: string;
  extraNotes?: string;
  description?: string;
  appVersion?: string;
  platform?: 'Android APK' | 'Web PWA';
  schemaVersion?: number;
}

const USAGE_LABELS: Record<TemplateUsageOption, string> = {
  none: 'فقط تاریخ',
  km: 'کیلومتر',
  hours: 'ساعت',
  unsure: 'مطمئن نیستم',
};

const USAGE_MAP: Record<TemplateUsageOption, string> = {
  none: 'none',
  km: 'km',
  hours: 'hours',
  unsure: 'tbd',
};

const GITHUB_LABELS: Record<FeedbackMode, string> = {
  template_request: 'template-request',
  bug: 'bug',
  feedback: 'enhancement',
};

const MAX_ISSUE_URL_LEN = 7000;

export function formatFeedbackTitle(input: FeedbackSubmission): string {
  if (input.mode === 'template_request') {
    const name = input.assetCategoryName?.trim() || 'قالب وسیله جدید';
    return `[Template Request] ${name}`;
  }
  const title = input.title?.trim() || (input.mode === 'bug' ? 'گزارش مشکل' : 'پیشنهاد بهبود');
  return input.mode === 'bug' ? `[Bug] ${title}` : `[Feedback] ${title}`;
}

export function formatFeedbackMarkdown(input: FeedbackSubmission): string {
  const version = input.appVersion ?? APP_CONFIG.version;
  const platform = input.platform ?? 'Web PWA';
  const schema = input.schemaVersion ?? SCHEMA_VERSION;

  const metaLines = [
    '### مشخصات فنی محیط',
    `- **نسخه برنامه:** \`v${version}\``,
    `- **پلتفرم:** ${platform}`,
    `- **نسخه اسکیما:** \`v${schema}\``,
  ];

  if (input.mode === 'template_request') {
    const assetName = input.assetCategoryName?.trim() || '—';
    const usage = input.usageCalculation ?? 'unsure';
    const servicesRaw = input.suggestedServices?.trim() || '—';
    const extra = input.extraNotes?.trim();

    const suggestedList = servicesRaw
      .split(/[\n،]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const yamlSpec = [
      '```yaml',
      'kind: template-request',
      `assetName: "${assetName.replace(/"/g, '\\"')}"`,
      `usageUnit: ${USAGE_MAP[usage]}`,
      'suggestedRules:',
      ...(suggestedList.length
        ? suggestedList.map((rule) => `  - "${rule.replace(/"/g, '\\"')}"`)
        : ['  - "TBD"']),
      ...(extra ? [`notes: "${extra.replace(/"/g, '\\"')}"`] : []),
      '```',
    ];

    return [
      '## درخواست قالب وسیله جدید',
      '',
      `- **نام وسیله یا دسته:** ${assetName}`,
      `- **نحوه محاسبه کارکرد:** ${USAGE_LABELS[usage]}`,
      `- **سرویس‌ها یا بخش‌های پیشنهادی:**`,
      servicesRaw,
      ...(extra ? ['', `- **نکات یا اصلاح ساختار فعلی:**`, extra] : []),
      '',
      '### مشخصات ساختاریافته (Agent-Ready)',
      ...yamlSpec,
      '',
      ...metaLines,
    ].join('\n');
  }

  const heading = input.mode === 'bug' ? '## گزارش مشکل / باگ' : '## نقد و پیشنهاد بهبود';
  const title = input.title?.trim() || '—';
  const desc = input.description?.trim() || '—';

  return [heading, '', `**عنوان:** ${title}`, '', '**شرح:**', desc, '', ...metaLines].join('\n');
}

export function buildGitHubIssueUrl(input: FeedbackSubmission): {
  url: string;
  body: string;
  truncated: boolean;
} {
  const title = formatFeedbackTitle(input);
  const fullBody = formatFeedbackMarkdown(input);
  const label = GITHUB_LABELS[input.mode];
  const baseUrl = `${APP_CONFIG.repoUrl}/issues/new`;

  const makeUrl = (bodyText: string) => {
    const params = new URLSearchParams({
      title,
      body: bodyText,
      labels: label,
    });
    return `${baseUrl}?${params.toString()}`;
  };

  let url = makeUrl(fullBody);
  if (url.length <= MAX_ISSUE_URL_LEN) {
    return { url, body: fullBody, truncated: false };
  }

  // Binary search or trim body safely so GitHub URL stays well within browser limits.
  const suffix = '\n\n...(ادامه متن به دلیل محدودیت طول لینک حذف شد؛ متن کامل در کلیپ‌بورد کپی شد)';
  let low = 200;
  let high = fullBody.length;
  let best = fullBody.slice(0, 200) + suffix;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const candidate = fullBody.slice(0, mid) + suffix;
    if (makeUrl(candidate).length <= MAX_ISSUE_URL_LEN) {
      best = candidate;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  url = makeUrl(best);
  return { url, body: fullBody, truncated: true };
}
