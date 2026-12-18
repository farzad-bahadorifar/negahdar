import {
  buildGitHubIssueUrl,
  formatFeedbackMarkdown,
  formatFeedbackTitle,
} from './feedback-formatter';

describe('feedback-formatter', () => {
  it('formats agent-ready YAML spec for template requests without personal data', () => {
    const md = formatFeedbackMarkdown({
      mode: 'template_request',
      assetCategoryName: 'کولر گازی اسپلیت',
      usageCalculation: 'hours',
      suggestedServices: 'شست‌وشوی فیلتر پنل، سرویس کندانسور سالانه',
      extraNotes: 'نوع گاز مبرد در مشخصات ثبت شود',
      appVersion: '1.2.0',
      platform: 'Android APK',
      schemaVersion: 1,
    });

    expect(md).toContain('## درخواست قالب وسیله جدید');
    expect(md).toContain('kind: template-request');
    expect(md).toContain('usageUnit: hours');
    expect(md).toContain('- "شست‌وشوی فیلتر پنل"');
    expect(md).toContain('`v1.2.0`');
    expect(md).toContain('Android APK');
    expect(md).toContain('`v1`');
  });

  it('builds encoded GitHub Issue URLs with correct labels and length guard', () => {
    const bugIssue = buildGitHubIssueUrl({
      mode: 'bug',
      title: 'خطای بازکردن بکاپ',
      description: 'پس از انتخاب فایل پیغام خطا نمایش داده شد.',
      appVersion: '1.2.0',
      platform: 'Web PWA',
      schemaVersion: 1,
    });

    expect(bugIssue.truncated).toBe(false);
    expect(bugIssue.url).toContain('/issues/new?');
    const parsed = new URL(bugIssue.url);
    expect(parsed.searchParams.get('labels')).toBe('bug');
    expect(parsed.searchParams.get('title')).toBe('[Bug] خطای بازکردن بکاپ');
    expect(parsed.searchParams.get('body')).toContain('پس از انتخاب فایل پیغام خطا نمایش داده شد.');

    const tplTitle = formatFeedbackTitle({
      mode: 'template_request',
      assetCategoryName: 'اسپرسوساز',
    });
    expect(tplTitle).toBe('[Template Request] اسپرسوساز');

    const longIssue = buildGitHubIssueUrl({
      mode: 'feedback',
      title: 'پیشنهاد طولانی',
      description: 'متن آزمایشی بسیار طولانی '.repeat(600),
      appVersion: '1.2.0',
      platform: 'Web PWA',
      schemaVersion: 1,
    });
    expect(longIssue.truncated).toBe(true);
    expect(longIssue.url.length).toBeLessThanOrEqual(7000);
    expect(longIssue.url).toContain('labels=enhancement');
  });
});
