import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { getMeta, loadDays, putDay, putDays, setMeta } from '../lib/db';
import { emptyDay } from '../lib/model';

describe('IndexedDB', () => {
  it('speichert Tage, Löschmarker und Meta', async () => {
    await putDay('2026-12-02', { ...emptyDay(), ts: 1, cnt: { vvl: 4 } });
    await putDays({ '2026-12-03': { del: true, ts: 2 } });
    await setMeta('lastBackup', 123);
    const days = await loadDays();
    expect((days['2026-12-02'] as any).cnt.vvl).toBe(4);
    expect(days['2026-12-03']).toEqual({ del: true, ts: 2 });
    expect(await getMeta('lastBackup')).toBe(123);
  });
});
