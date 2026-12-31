import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { ChevronDown, ChevronRight, Plus, Trash2, Edit, CheckCircle, User } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

interface Debt {
  id: string;
  amount: number;
  debt_date: string;
  description: string | null;
  is_settled: boolean;
}

interface Payment {
  id: string;
  debt_id: string;
  amount: number;
  payment_date: string;
  description: string | null;
  created_by_name?: string | null;
}

interface PersonDebtCardProps {
  personName: string;
  debts: Debt[];
  payments: Payment[];
  debtType: 'i_owe' | 'they_owe';
  onAddDebt: (personName: string) => void;
  onAddPayment: (debt: Debt & { person_name: string }) => void;
  onEditDebt: (debt: Debt & { person_name: string }) => void;
}

export default function PersonDebtCard({
  personName, debts, payments, debtType, onAddDebt, onAddPayment, onEditDebt,
}: PersonDebtCardProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [debtToDelete, setDebtToDelete] = useState<string | null>(null);
  const [paymentToDelete, setPaymentToDelete] = useState<Payment | null>(null);

  const [showSettled, setShowSettled] = useState<boolean | null>(null);

  const activeDebts = debts.filter(d => !d.is_settled);
  const settledDebts = debts.filter(d => d.is_settled);
  // A fully repaid person opens straight onto their settled debts
  const settledOpen = showSettled ?? activeDebts.length === 0;
  const paidOverall = payments
    .filter(p => debts.some(d => d.id === p.debt_id))
    .reduce((sum, p) => sum + Number(p.amount), 0);
  const remaining = activeDebts.reduce((sum, d) => sum + Math.max(0, Number(d.amount)
    - payments.filter(p => p.debt_id === d.id).reduce((s, p) => s + Number(p.amount), 0)), 0);

  const getDebtPayments = (debtId: string) => payments.filter(p => p.debt_id === debtId);
  const getDebtRemaining = (debt: Debt) => {
    const paid = getDebtPayments(debt.id).reduce((sum, p) => sum + Number(p.amount), 0);
    return Math.max(0, Number(debt.amount) - paid);
  };

  const deleteDebt = useMutation({
    mutationFn: async (debtId: string) => {
      const { error } = await supabase.from('debts').delete().eq('id', debtId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['debts'] });
      queryClient.invalidateQueries({ queryKey: ['debt-stats'] });
      setDebtToDelete(null);
      toast({ title: t('debts.debtDeleted'), description: t('debts.debtDeletedDesc') });
    },
  });

  const markAsSettled = useMutation({
    mutationFn: async (debtId: string) => {
      const { error } = await supabase.from('debts').update({ is_settled: true }).eq('id', debtId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['debts'] });
      queryClient.invalidateQueries({ queryKey: ['debt-stats'] });
      toast({ title: t('debts.debtSettled'), description: t('debts.debtSettledDesc') });
    },
  });

  const deletePaymentMutation = useMutation({
    mutationFn: async (paymentId: string) => {
      const { error } = await supabase.from('debt_payments').delete().eq('id', paymentId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['debt-payments'] });
      queryClient.invalidateQueries({ queryKey: ['debts'] });
      queryClient.invalidateQueries({ queryKey: ['debt-stats'] });
      setPaymentToDelete(null);
      toast({ title: t('debts.paymentDeleted'), description: t('debts.paymentDeletedDesc') });
    },
  });

  if (debts.length === 0) return null;

  const renderDebt = (debt: Debt) => {
                const debtPayments = getDebtPayments(debt.id);
                const debtRemaining = getDebtRemaining(debt);
                const debtPaid = debtPayments.reduce((sum, p) => sum + Number(p.amount), 0);

                return (
                  <div key={debt.id} className="p-2 md:p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="outline" className="text-[10px] md:text-xs font-mono">
                            {format(new Date(debt.debt_date), 'dd/MM/yyyy')}
                          </Badge>
                          <span className="font-mono text-sm">{Number(debt.amount).toLocaleString('fr-FR')} CFA</span>
                          {debt.is_settled && (
                            <Badge variant="outline" className="text-[10px] px-1 py-0 gap-0.5 border-success text-success">
                              <CheckCircle className="w-2.5 h-2.5" />
                              {t('debts.settled')}
                            </Badge>
                          )}
                        </div>
                        {debt.description && <p className="text-xs text-muted-foreground mt-1 truncate">{debt.description}</p>}
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="font-mono font-bold text-sm">{(debt.is_settled ? 0 : debtRemaining).toLocaleString('fr-FR')}</p>
                        {debtPaid > 0 && <p className="text-[10px] text-success">-{debtPaid.toLocaleString('fr-FR')}</p>}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1 mt-2 pt-2 border-t border-dashed">
                      {!debt.is_settled && (
                        <Button variant="ghost" size="icon" onClick={() => onAddPayment({ ...debt, person_name: personName })} className="h-6 w-6 md:h-7 md:w-7 text-success hover:text-success">
                          <Plus className="w-3 h-3 md:w-3.5 md:h-3.5" />
                        </Button>
                      )}
                      {debtRemaining === 0 && !debt.is_settled && (
                        <Button variant="ghost" size="icon" onClick={() => markAsSettled.mutate(debt.id)} className="h-6 w-6 md:h-7 md:w-7 text-primary hover:text-primary">
                          <CheckCircle className="w-3 h-3 md:w-3.5 md:h-3.5" />
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" onClick={() => onEditDebt({ ...debt, person_name: personName })} className="h-6 w-6 md:h-7 md:w-7">
                        <Edit className="w-3 h-3 md:w-3.5 md:h-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => setDebtToDelete(debt.id)} className="h-6 w-6 md:h-7 md:w-7 text-destructive hover:text-destructive">
                        <Trash2 className="w-3 h-3 md:w-3.5 md:h-3.5" />
                      </Button>
                    </div>

                    {debtPayments.length > 0 && (
                      <div className="mt-2 space-y-1">
                        <p className="text-[10px] md:text-xs font-medium text-muted-foreground">{t('debts.repaymentHistory')}:</p>
                        {debtPayments.map((payment) => (
                          <div key={payment.id} className="flex items-center justify-between p-1.5 md:p-2 rounded bg-background text-xs">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className="text-muted-foreground font-mono flex-shrink-0">{format(new Date(payment.payment_date), 'dd/MM/yy')}</span>
                              {payment.created_by_name && (
                                <Badge variant="outline" className="text-[9px] h-4 px-1 flex-shrink-0">
                                  {payment.created_by_name}
                                </Badge>
                              )}
                              {payment.description && <span className="text-muted-foreground truncate">• {payment.description}</span>}
                            </div>
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              <span className="font-mono text-success">+{Number(payment.amount).toLocaleString('fr-FR')}</span>
                              <Button variant="ghost" size="icon" onClick={() => setPaymentToDelete(payment)} className="h-5 w-5 text-destructive hover:text-destructive">
                                <Trash2 className="w-2.5 h-2.5" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
  };

  return (
    <>
    <Card className="shadow-card overflow-hidden">
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CollapsibleTrigger asChild>
          <div className="p-3 md:p-4 cursor-pointer hover:bg-muted/50 transition-colors">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 md:gap-3 min-w-0">
                {isOpen ? <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" /> : <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />}
                <div className="w-8 h-8 md:w-10 md:h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <User className="w-4 h-4 md:w-5 md:h-5 text-primary" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm md:text-base truncate">{personName}</p>
                  <p className="text-[10px] md:text-xs text-muted-foreground">
                    {activeDebts.length > 0 && <>{activeDebts.length} {activeDebts.length === 1 ? t('debts.debt') : t('debts.debtsLabel')}</>}
                    {activeDebts.length > 0 && settledDebts.length > 0 && ' · '}
                    {settledDebts.length > 0 && <span className="text-success">{settledDebts.length} {t('debts.settled')}</span>}
                  </p>
                </div>
              </div>
              <div className="text-right flex-shrink-0">
                <p className={`font-mono font-bold text-sm md:text-lg ${debtType === 'they_owe' ? 'text-success' : 'text-destructive'}`}>
                  {debtType === 'they_owe' ? '+' : '-'}{remaining.toLocaleString('fr-FR')}
                </p>
                {paidOverall > 0 && (
                  <p className="text-[10px] md:text-xs text-success">
                    {t('debts.paid')}: {paidOverall.toLocaleString('fr-FR')}
                  </p>
                )}
              </div>
            </div>
          </div>
        </CollapsibleTrigger>

        <CollapsibleContent>
          <div className="border-t bg-muted/30">
            <div className="p-2 md:p-3 border-b flex flex-wrap justify-end gap-2">
              <Button variant="outline" size="sm" disabled={remaining <= 0} onClick={() => onAddPayment({
                person_name: personName, debt_type: debtType, amount: remaining,
                person_repayment: true, debts, payments,
              } as any)} className="gap-1.5 h-8 text-xs text-success">
                <Plus className="w-3 h-3" />
                {t('debts.repayPerson')}
              </Button>
              <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); onAddDebt(personName); }} className="gap-1.5 h-7 md:h-8 text-xs">
                <Plus className="w-3 h-3" />
                {t('debts.addDebtForPerson')}
              </Button>
            </div>

            <div className="divide-y">
              {activeDebts.map(renderDebt)}
            </div>

            {settledDebts.length > 0 && (
              <div className="border-t">
                <button
                  type="button"
                  onClick={() => setShowSettled(!settledOpen)}
                  className="w-full flex items-center justify-between gap-2 p-2 md:p-3 text-xs font-medium text-success hover:bg-muted/50 transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5" />
                    {t('debts.settledDebts')} ({settledDebts.length})
                  </span>
                  {settledOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />}
                </button>
                {settledOpen && <div className="divide-y border-t">{settledDebts.map(renderDebt)}</div>}
              </div>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </Card>

    {/* Delete Debt Confirmation */}
    <AlertDialog open={!!debtToDelete} onOpenChange={(open) => !open && setDebtToDelete(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('confirmDelete.title')}</AlertDialogTitle>
          <AlertDialogDescription>{t('confirmDelete.debt')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction onClick={() => debtToDelete && deleteDebt.mutate(debtToDelete)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            {t('common.delete')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    {/* Delete Payment Confirmation */}
    <AlertDialog open={!!paymentToDelete} onOpenChange={(open) => !open && setPaymentToDelete(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('confirmDelete.title')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('confirmDelete.debtPayment', { amount: paymentToDelete ? Number(paymentToDelete.amount).toLocaleString('fr-FR') : '' })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction onClick={() => paymentToDelete && deletePaymentMutation.mutate(paymentToDelete.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            {t('common.delete')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
