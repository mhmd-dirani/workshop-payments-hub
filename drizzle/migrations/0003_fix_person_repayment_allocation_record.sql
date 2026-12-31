CREATE OR REPLACE FUNCTION public.record_person_debt_repayment(_person_name text, _debt_type text, _amount numeric, _payment_date date, _description text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE current_debt record; balance numeric := 0; remaining_amount numeric := _amount; portion numeric; allocations jsonb := '[]'::jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN RAISE EXCEPTION 'Admin access required' USING ERRCODE='42501'; END IF;
 IF _person_name IS NULL OR btrim(_person_name) = '' OR _debt_type IS NULL OR _debt_type NOT IN ('i_owe','they_owe') OR _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount <= 0 OR _payment_date IS NULL OR length(COALESCE(_description,'')) > 500 THEN RAISE EXCEPTION 'Invalid repayment'; END IF;
 PERFORM id FROM public.debts WHERE person_name = _person_name AND debt_type = _debt_type ORDER BY debt_date, created_at, id FOR UPDATE;
 SELECT COALESCE(sum(greatest(0, d.amount - COALESCE((SELECT sum(p.amount) FROM public.debt_payments p WHERE p.debt_id=d.id),0))),0) INTO balance FROM public.debts d WHERE d.person_name=_person_name AND d.debt_type=_debt_type AND NOT d.is_settled AND d.status <> 'pending' AND position('[WORKER_DEBT]' in COALESCE(d.description,''))=0 AND position('[ADVANCE_DEBT]' in COALESCE(d.description,''))=0;
 IF _amount > balance THEN RAISE EXCEPTION 'Repayment exceeds remaining balance'; END IF;
 FOR current_debt IN SELECT d.id, greatest(0,d.amount-COALESCE((SELECT sum(p.amount) FROM public.debt_payments p WHERE p.debt_id=d.id),0)) AS outstanding FROM public.debts d WHERE d.person_name=_person_name AND d.debt_type=_debt_type AND NOT d.is_settled AND d.status <> 'pending' AND position('[WORKER_DEBT]' in COALESCE(d.description,''))=0 AND position('[ADVANCE_DEBT]' in COALESCE(d.description,''))=0 ORDER BY d.debt_date,d.created_at,d.id LOOP
  EXIT WHEN remaining_amount=0;
  portion := least(remaining_amount,current_debt.outstanding);
  IF portion > 0 THEN
   INSERT INTO public.debt_payments(debt_id,amount,payment_date,description,created_by) VALUES(current_debt.id,portion,_payment_date,_description,auth.uid());
   allocations := allocations || jsonb_build_array(jsonb_build_object('debt_id',current_debt.id,'amount',portion));
   remaining_amount := remaining_amount-portion;
  END IF;
 END LOOP;
 IF remaining_amount <> 0 THEN RAISE EXCEPTION 'Balance changed; try again'; END IF;
 RETURN jsonb_build_object('amount',_amount,'remaining',balance-_amount,'allocations',allocations);
END; $$;
REVOKE ALL ON FUNCTION public.record_person_debt_repayment(text,text,numeric,date,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_person_debt_repayment(text,text,numeric,date,text) TO authenticated;