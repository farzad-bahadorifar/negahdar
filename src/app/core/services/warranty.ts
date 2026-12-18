import { fa } from './numbers';

export interface WarrantyStatusInfo {
  state: 'active' | 'expiring' | 'expired';
  tone: 'ok' | 'soon' | 'unset';
  daysRemaining: number;
  label: string;
}

export function getWarrantyStatus(
  warrantyUntil?: string,
  now = new Date(),
): WarrantyStatusInfo | null {
  if (!warrantyUntil) return null;
  const isoDay = warrantyUntil.slice(0, 10);
  const targetMs = Date.parse(isoDay);
  if (Number.isNaN(targetMs)) return null;

  const todayMs = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const daysRemaining = Math.round((targetMs - todayMs) / 86400000);

  if (daysRemaining < 0) {
    return {
      state: 'expired',
      tone: 'unset',
      daysRemaining,
      label: 'گارانتی به پایان رسیده',
    };
  }

  if (daysRemaining === 0) {
    return {
      state: 'expiring',
      tone: 'soon',
      daysRemaining: 0,
      label: 'امروز پایان گارانتی',
    };
  }

  if (daysRemaining <= 30) {
    return {
      state: 'expiring',
      tone: 'soon',
      daysRemaining,
      label: `${fa(daysRemaining)} روز تا پایان گارانتی`,
    };
  }

  const totalMonths = Math.floor(daysRemaining / 30);
  if (totalMonths >= 12) {
    const years = Math.floor(totalMonths / 12);
    const remMonths = totalMonths % 12;
    const span = remMonths > 0 ? `${fa(years)} سال و ${fa(remMonths)} ماه` : `${fa(years)} سال`;
    return {
      state: 'active',
      tone: 'ok',
      daysRemaining,
      label: `${span} تا پایان گارانتی`,
    };
  }

  return {
    state: 'active',
    tone: 'ok',
    daysRemaining,
    label: `${fa(Math.max(1, totalMonths))} ماه تا پایان گارانتی`,
  };
}
