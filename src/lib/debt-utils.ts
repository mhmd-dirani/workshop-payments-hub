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
    if (debt.description?.includes('[WORKER_DEBT]') || debt.status === 'pending') return;
    const existing = groups.get(debt.person_name) || [];
    existing.push(debt);
    groups.set(debt.person_name, existing);
  });
  const hasOpen = (list: T[]) => list.some((d) => !d.is_settled);
  return new Map(
    Array.from(groups.entries()).sort((a, b) => Number(hasOpen(b[1])) - Number(hasOpen(a[1])))
  );
}
