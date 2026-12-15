import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchWorkshopExportData } from './workshop-export-data';

const state = vi.hoisted(() => ({ cap: 1000, fail: false, calls: [] as any[] }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      let workshop: string | undefined;
      const orders: string[] = [];
      const query = {
        select: () => query,
        eq: (_key: string, value: string) => { workshop = value; return query; },
        order: (key: string) => { orders.push(key); return query; },
        range: async (from: number, to: number) => {
          state.calls.push({ table, workshop, orders, from, to });
          if (state.fail && table === 'payments' && from > 0) {
            return { data: null, error: new Error('Page failed') };
          }
          const length = Math.max(0, Math.min(2105 - from, state.cap, to - from + 1));
          return { data: Array.from({ length }, (_, i) => ({ id: from + i, amount: 10 })), error: null };
        },
      };
      return query;
    },
  },
}));

beforeEach(() => { state.cap = 1000; state.fail = false; state.calls = []; });

describe('complete workshop exports', () => {
  it('exports all 2105 payments and every related dataset without duplicates', async () => {
    const data = await fetchWorkshopExportData('sablier');
    for (const rows of Object.values(data)) {
      expect(rows).toHaveLength(2105);
      expect(new Set(rows.map(row => row.id)).size).toBe(2105);
    }
    expect(data.paymentsData.reduce((sum, row) => sum + row.amount, 0)).toBe(21050);
    for (const call of state.calls) {
      expect(call.orders.at(-1)).toBe(call.table === 'profiles' ? 'user_id' : 'id');
      if (!['workers', 'profiles'].includes(call.table)) expect(call.workshop).toBe('sablier');
    }
  });

  it('continues when the service returns fewer rows than requested', async () => {
    state.cap = 300;
    const data = await fetchWorkshopExportData('sablier');
    expect(data.paymentsData).toHaveLength(2105);
    expect(state.calls.filter(call => call.table === 'payments').map(call => call.from))
      .toEqual([0, 300, 600, 900, 1200, 1500, 1800, 2100, 2105]);
  });

  it('blocks a partial export when a later payments page fails', async () => {
    state.fail = true;
    await expect(fetchWorkshopExportData('sablier')).rejects.toThrow('Page failed');
  });
});