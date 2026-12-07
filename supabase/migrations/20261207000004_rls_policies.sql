-- Row-Level Security (RLS) Policies for Church Financial Management System

-- Helper: check if current auth user belongs to the church
CREATE OR REPLACE FUNCTION public.user_has_church_access(p_church_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = auth.uid() AND u.church_id = p_church_id AND u.is_active = TRUE
  )
  OR EXISTS (
    SELECT 1 FROM public.church_memberships cm
    WHERE cm.user_id = auth.uid() AND cm.church_id = p_church_id AND cm.is_active = TRUE
  );
$$;

-- Helper: get current auth user's role name for a church
CREATE OR REPLACE FUNCTION public.user_role_name(p_church_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT r.name
  FROM public.users u
  JOIN public.roles r ON r.id = u.role_id
  WHERE u.id = auth.uid() AND u.church_id = p_church_id AND u.is_active = TRUE
  LIMIT 1;
$$;

-- Enable RLS and apply church-isolated, role-based policies
DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'families', 'members', 'financial_periods', 'funds', 'fund_transactions',
    'financial_accounts', 'tithe_periods', 'tithe_payments', 'tithe_allocations',
    'offering_sessions', 'offering_collections', 'income_categories', 'donors',
    'income_transactions', 'expense_categories', 'expenses', 'expense_approvals',
    'chart_of_accounts', 'journal_entries', 'journal_lines', 'receipts', 'audit_logs'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);

    EXECUTE format('DROP POLICY IF EXISTS church_read_policy ON public.%I;', t);
    EXECUTE format(
      'CREATE POLICY church_read_policy ON public.%I FOR SELECT TO authenticated USING (public.user_has_church_access(church_id));',
      t
    );

    EXECUTE format('DROP POLICY IF EXISTS church_write_policy ON public.%I;', t);
    EXECUTE format(
      'CREATE POLICY church_write_policy ON public.%I FOR ALL TO authenticated USING (public.user_role_name(church_id) IN (''Super Admin'', ''Secretary'', ''Church Secretary'', ''Treasurer'')) WITH CHECK (public.user_role_name(church_id) IN (''Super Admin'', ''Secretary'', ''Church Secretary'', ''Treasurer''));',
      t
    );
  END LOOP;
END $$;

-- Churches table RLS
ALTER TABLE public.churches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS churches_read ON public.churches;
CREATE POLICY churches_read ON public.churches FOR SELECT TO authenticated USING (public.user_has_church_access(id));
DROP POLICY IF EXISTS churches_write ON public.churches;
CREATE POLICY churches_write ON public.churches FOR ALL TO authenticated
  USING (public.user_role_name(id) IN ('Super Admin', 'Secretary', 'Church Secretary'))
  WITH CHECK (public.user_role_name(id) IN ('Super Admin', 'Secretary', 'Church Secretary'));
