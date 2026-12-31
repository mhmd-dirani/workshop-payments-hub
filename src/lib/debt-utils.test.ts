import { describe, expect, it } from 'vitest';
import { groupDebtsByPerson } from './debt-utils';

const debt = (id: string, person_name: string, is_settled: boolean, extra = {}) => ({
  id, person_name, is_settled, description: null, status: 'approved', ...extra,
});

describe('debts list', () => {
  it('keeps a fully repaid debt listed, marked as settled', () => {
    const groups = groupDebtsByPerson([debt('1', 'Abo Saleh', true)]);
    expect(groups.get('Abo Saleh')).toEqual([expect.objectContaining({ id: '1', is_settled: true })]);
  });

  it('lists people who still owe before fully repaid people', () => {
    const groups = groupDebtsByPerson([
      debt('1', 'Jini', true),
      debt('2', 'Hassan Kobeissi', false),
      debt('3', 'Hassan Kobeissi', true),
    ]);
    expect(Array.from(groups.keys())).toEqual(['Hassan Kobeissi', 'Jini']);
    expect(groups.get('Hassan Kobeissi')).toHaveLength(2);
  });

  it('leaves out worker debts and debts awaiting approval', () => {
    const groups = groupDebtsByPerson([
      debt('1', 'Worker', false, { description: 'x [WORKER_DEBT]' }),
      debt('2', 'Gris2', false, { status: 'pending' }),
    ]);
    expect(groups.size).toBe(0);
  });
});
