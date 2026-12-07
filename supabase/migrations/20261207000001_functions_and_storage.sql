-- Private Storage Buckets
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('church-logos', 'church-logos', false),
  ('expense-invoices', 'expense-invoices', false),
  ('donation-documents', 'donation-documents', false),
  ('generated-receipts', 'generated-receipts', false),
  ('supporting-documents', 'supporting-documents', false)
ON CONFLICT (id) DO NOTHING;

-- Atomic PostgreSQL Function: post_tithe_payment_tx
CREATE OR REPLACE FUNCTION public.post_tithe_payment_tx(
  p_church_id UUID,
  p_family_id UUID,
  p_payment_date DATE,
  p_total_amount NUMERIC,
  p_payment_method TEXT,
  p_reference_number TEXT,
  p_financial_account_id UUID,
  p_fund_id UUID,
  p_received_by UUID,
  p_remarks TEXT,
  p_allocations JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_count INT;
  v_receipt TEXT;
  v_payment_id UUID;
  v_cat_id UUID;
  v_alloc JSONB;
BEGIN
  SELECT COUNT(*) INTO v_count FROM tithe_payments WHERE church_id = p_church_id;
  v_receipt := 'TIT-' || EXTRACT(YEAR FROM p_payment_date)::INT || '-' || LPAD((v_count + 1)::TEXT, 4, '0');

  INSERT INTO tithe_payments (
    church_id, family_id, receipt_number, payment_date, total_amount,
    payment_method, reference_number, financial_account_id, fund_id, received_by, remarks
  ) VALUES (
    p_church_id, p_family_id, v_receipt, p_payment_date, p_total_amount,
    p_payment_method, p_reference_number, p_financial_account_id, p_fund_id, p_received_by, p_remarks
  ) RETURNING id INTO v_payment_id;

  FOR v_alloc IN SELECT * FROM jsonb_array_elements(p_allocations)
  LOOP
    INSERT INTO tithe_allocations (
      church_id, tithe_payment_id, tithe_period_id, family_id, allocated_amount, allocation_status
    ) VALUES (
      p_church_id,
      v_payment_id,
      (v_alloc->>'tithe_period_id')::UUID,
      p_family_id,
      (v_alloc->>'allocated_amount')::NUMERIC,
      COALESCE(v_alloc->>'allocation_status', 'paid')
    );
  END LOOP;

  SELECT id INTO v_cat_id FROM income_categories WHERE church_id = p_church_id AND name = 'Monthly Tithe' LIMIT 1;
  IF v_cat_id IS NOT NULL THEN
    INSERT INTO income_transactions (
      church_id, income_reference, transaction_date, source_type, income_category_id,
      amount, payment_method, reference_number, financial_account_id, fund_id, entered_by, remarks
    ) VALUES (
      p_church_id, v_receipt, p_payment_date, 'tithe', v_cat_id,
      p_total_amount, p_payment_method, p_reference_number, p_financial_account_id, p_fund_id, p_received_by, COALESCE(p_remarks, 'Monthly Tithe')
    );
  END IF;

  UPDATE financial_accounts
  SET current_balance = current_balance + p_total_amount, updated_at = NOW()
  WHERE id = p_financial_account_id AND church_id = p_church_id;

  INSERT INTO audit_logs (church_id, user_id, action, entity_type, entity_id, new_values)
  VALUES (p_church_id, p_received_by, 'TITHE_PAYMENT_POSTED', 'tithe_payments', v_payment_id, jsonb_build_object('receipt_number', v_receipt, 'amount', p_total_amount));

  RETURN jsonb_build_object('payment_id', v_payment_id, 'receipt_number', v_receipt);
END;
$$;
