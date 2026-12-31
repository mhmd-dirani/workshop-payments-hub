export interface ListedDebt {
  id: string;
  person_name: string;
  is_settled: boolean;
  description?: string | null;
  status?: string | null;
}

/**
 * Groups the debts shown on the Debts page by person.
 * Repaid (settled) debts stay listed so their history is never hidden;
 * worker debts and debts awaiting approval are handled elsewhere.
 * People who still owe money come first, fully repaid people last.
 */
export function groupDebtsByPerson<T extends ListedDebt>(debts: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  debts.forEach((debt) => {
    if (debt.description?.includes('[WORKER_DEBT]') || debt.description?.includes('[ADVANCE_DEBT]') || debt.status === 'pending') return;
    const existing = groups.get(debt.person_name) || [];
    existing.push(debt);
    groups.set(debt.person_name, existing);
  });
  const hasOpen = (list: T[]) => list.some((d) => !d.is_settled);
  return new Map(
    Array.from(groups.entries()).sort((a, b) => Number(hasOpen(b[1])) - Number(hasOpen(a[1])))
  );
}

export interface RepayableDebt extends ListedDebt {
  amount: number;
  debt_date: string;
  created_at?: string;
}

export function allocatePersonRepayment(
  debts: RepayableDebt[], payments: { debt_id: string; amount: number }[], amount: number,
) {
  const eligible = debts.filter(d => !d.is_settled && d.status !== 'pending'
    && !d.description?.includes('[WORKER_DEBT]') && !d.description?.includes('[ADVANCE_DEBT]'));
  const balances = eligible.map(d => ({ ...d, remaining: Math.max(0, Number(d.amount)
    - payments.filter(p => p.debt_id === d.id).reduce((s, p) => s + Number(p.amount), 0)) }))
    .sort((a, b) => a.debt_date.localeCompare(b.debt_date)
      || (a.created_at || '').localeCompare(b.created_at || '') || a.id.localeCompare(b.id));
  const total = balances.reduce((s, d) => s + d.remaining, 0);
  if (!Number.isFinite(amount) || amount <= 0 || amount > total) throw new Error('Invalid repayment amount');
  let left = amount;
  return balances.flatMap(d => {
    const portion = Math.min(left, d.remaining);
    left -= portion;
    return portion > 0 ? [{ debt_id: d.id, debt_date: d.debt_date, amount: portion }] : [];
  });
}
