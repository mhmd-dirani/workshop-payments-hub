import { useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import { allocatePersonRepayment } from '@/lib/debt-utils';

type PaymentFormData = { amount: number; payment_date: string; description?: string };
interface DebtPaymentFormProps { debt: any; open: boolean; onOpenChange: (open: boolean) => void }

export default function DebtPaymentForm({ debt, open, onOpenChange }: DebtPaymentFormProps) {
  const { user } = useAuth();
  const { t } = useTranslation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const personRepayment = !!debt.person_repayment;
  const schema = z.object({
    amount: z.coerce.number().positive(t('debts.positiveAmount')),
    payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, t('debts.dateRequired')),
    description: z.string().max(500, t('debts.noteTooLong')).optional(),
  }).superRefine((data, ctx) => {
    if (personRepayment && data.amount > Number(debt.amount)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['amount'], message: t('debts.exceedsBalance') });
    }
  });
  const form = useForm<PaymentFormData>({ resolver: zodResolver(schema), defaultValues: {
    amount: 0, payment_date: format(new Date(), 'yyyy-MM-dd'), description: '',
  } });
  useEffect(() => {
    if (open) form.reset({ amount: 0, payment_date: format(new Date(), 'yyyy-MM-dd'), description: '' });
  }, [debt, open, form]);
  const amount = Number(form.watch('amount'));
  let allocation: ReturnType<typeof allocatePersonRepayment> = [];
  if (personRepayment && amount > 0 && amount <= Number(debt.amount)) {
    allocation = allocatePersonRepayment(debt.debts, debt.payments, amount);
  }
  const mutation = useMutation({
    mutationFn: async (data: PaymentFormData) => {
      if (personRepayment) {
        const { error } = await supabase.rpc('record_person_debt_repayment', {
          _person_name: debt.person_name, _debt_type: debt.debt_type, _amount: data.amount,
          _payment_date: data.payment_date, _description: data.description || null,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.from('debt_payments').insert([{
          debt_id: debt.id, amount: data.amount, payment_date: data.payment_date,
          description: data.description || null, created_by: user?.id,
        }]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      ['debts', 'debt-payments', 'debt-stats'].forEach(key => queryClient.invalidateQueries({ queryKey: [key] }));
      onOpenChange(false);
      form.reset();
      toast({ title: t('debts.repaymentRecorded'), description: t('debts.repaymentRecordedDesc') });
    },
    onError: () => toast({ title: t('common.error'), description: t('debts.repaymentFailed'), variant: 'destructive' }),
  });
  return (
    <Dialog open={open} onOpenChange={value => !mutation.isPending && onOpenChange(value)}>
      <DialogContent className="sm:max-w-md max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{personRepayment ? t('debts.repayPerson') : t('debts.addRepayment')}</DialogTitle>
          <DialogDescription>
            {debt.person_name}<br />
            {personRepayment ? t('debts.remaining') : t('debts.original')}: {Number(debt.amount).toLocaleString('fr-FR')} CFA
            {personRepayment && <span className="block mt-1">{t('debts.oldestFirst')}</span>}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(data => mutation.mutate(data))} className="space-y-3">
            <FormField control={form.control} name="amount" render={({ field }) => (
              <FormItem><FormLabel>{t('debts.paidAmount')} (CFA)</FormLabel><FormControl>
                <Input type="number" min="0" step="any" {...field} />
              </FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="payment_date" render={({ field }) => (
              <FormItem><FormLabel>{t('debts.debtDate')}</FormLabel><FormControl>
                <Input type="date" {...field} />
              </FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="description" render={({ field }) => (
              <FormItem><FormLabel>{t('debts.descriptionOptional')}</FormLabel><FormControl>
                <Textarea rows={2} {...field} />
              </FormControl><FormMessage /></FormItem>
            )} />
            {allocation.length > 0 && <div className="rounded-md bg-muted p-3 text-xs space-y-1" aria-live="polite">
              <p className="font-medium">{t('debts.allocationPreview')}</p>
              {allocation.map((item, index) => <p key={item.debt_id}>
                {t('debts.debt')} {index + 1} ({item.debt_date}): {item.amount.toLocaleString('fr-FR')} CFA
              </p>)}
              <p className="font-semibold">{t('debts.remaining')}: {(Number(debt.amount) - amount).toLocaleString('fr-FR')} CFA</p>
            </div>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
              <Button type="submit" disabled={mutation.isPending} className="bg-success text-success-foreground hover:bg-success/90">
                {mutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}{t('debts.recordRepayment')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
