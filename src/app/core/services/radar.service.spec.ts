import { RadarService } from './radar.service';
import { MaintenanceRule, ServiceLog } from '../models/schema.models';
const radar = new RadarService();
const rule: MaintenanceRule = {
  id: 'r',
  assetId: 'a',
  title: 'test',
  intervalUsage: 100,
  intervalDays: 10,
  warningThresholdPercent: 85,
  createdAt: '',
  updatedAt: '',
};
const log: ServiceLog = {
  id: 'l',
  assetId: 'a',
  title: 'test',
  date: '2026-01-01',
  ruleIds: ['r'],
  usageAtService: 0,
  attachmentIds: [],
  createdAt: '',
  updatedAt: '',
};
const now = new Date('2026-01-03');
describe('RadarService', () => {
  it('ignores unrelated logs', () =>
    expect(radar.calculate(rule, [{ ...log, ruleIds: [] }], 500, now).status).toBe('unset'));
  it('warns at the threshold', () =>
    expect(radar.calculate(rule, [log], 85, now)).toMatchObject({
      status: 'soon',
      remainingDays: 8,
      remainingUsage: 15,
      progressPercent: 85,
    }));
  it('expires on time alone', () =>
    expect(radar.calculate(rule, [log], undefined, new Date('2026-01-11')).status).toBe('overdue'));
  it('expires on usage first', () =>
    expect(radar.calculate(rule, [log], 101, now).status).toBe('overdue'));
  it('uses latest service', () =>
    expect(
      radar.calculate(rule, [{ ...log, date: '2026-01-02', usageAtService: 100 }, log], 101, now)
        .status,
    ).toBe('ok'));
});
