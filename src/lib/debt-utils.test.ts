import { describe, expect, it } from 'vitest';
import { groupDebtsByPerson, allocatePersonRepayment } from './debt-utils';

const debt = (id: string, person_name: string, is_settled: boolean, extra = {}) => ({
  id, person_name, is_settled, description: null, status: 'approved', ...extra,
});

describe('person repayment', () => {
  const loans = [5, 5, 10].map((amount, i) => ({
    ...debt(String(i + 1), 'Person', false), amount, debt_date: `2026-01-0${i + 1}`,
  }));
  it('allocates 7 across debts of 5, 5 and 10 leaving 13, without changing loans', () => {
    const result = allocatePersonRepayment([...loans].reverse(), [], 7);
    expect(result.map(p => [p.debt_id, p.amount])).toEqual([['1', 5], ['2', 2]]);
    expect(loans.reduce((s, d) => s + d.amount, 0) - result.reduce((s, p) => s + p.amount, 0)).toBe(13);
    expect(loans.map(d => d.amount)).toEqual([5, 5, 10]);
  });
  it('accounts for prior partial repayments', () => {
    expect(allocatePersonRepayment(loans, [{ debt_id: '1', amount: 3 }], 7)
      .map(p => [p.debt_id, p.amount])).toEqual([['1', 2], ['2', 5]]);
  });
  it('keeps pending, worker and settled loans outside allocation', () => {
    const excluded = [
      { ...loans[0], status: 'pending' },
      { ...loans[1], description: '[ADVANCE_DEBT]' },
      { ...loans[2], is_settled: true },
    ];
    expect(() => allocatePersonRepayment(excluded, [], 1)).toThrow();
  });
  it('rejects an overpayment and nonpositive amounts', () => {
    [21, 0, -1, NaN].forEach(amount => expect(() => allocatePersonRepayment(loans, [], amount)).toThrow());
  });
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
