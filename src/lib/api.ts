import { supabase } from './supabase';

export function getToken(): string | null {
  return null;
}

export function setToken(_token: string): void {}

export function clearToken(): void {}

async function getChurchId(): Promise<string> {
  const { data: sessionData } = await supabase.auth.getSession();
  const metaChurchId = sessionData.session?.user?.user_metadata?.church_id as string | undefined;
  if (metaChurchId && metaChurchId !== 'default') return metaChurchId;

  const { data } = await supabase.from('churches').select('id').limit(1).maybeSingle();
  if (data?.id) return data.id;
  throw new Error('No church configured in Supabase. Please run the SQL migration first.');
}

async function ensurePublicUser(churchId: string): Promise<string> {
  const { data: sess } = await supabase.auth.getSession();
  const authUser = sess.session?.user;
  if (!authUser) throw new Error('Authentication required');

  const { data: existing } = await supabase.from('users').select('id').eq('id', authUser.id).maybeSingle();
  if (existing?.id) return existing.id;

  let { data: role } = await supabase.from('roles').select('id').eq('church_id', churchId).limit(1).maybeSingle();
  if (!role?.id) {
    const { data: newRole } = await supabase
      .from('roles')
      .insert({ church_id: churchId, name: 'Super Admin', description: 'Complete application access', is_system: true })
      .select('id')
      .single();
    role = newRole;
  }

  const { data: created, error } = await supabase
    .from('users')
    .insert({
      id: authUser.id,
      church_id: churchId,
      role_id: role!.id,
      email: authUser.email || 'admin@church.org',
      password_hash: 'supabase-auth',
      full_name: (authUser.user_metadata?.full_name as string) || authUser.email || 'Admin',
    })
    .select('id')
    .single();

  if (error) throw new Error(error.message);
  return created.id;
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(String(options.body)) : {};
  const [cleanPath, queryString] = path.split('?');
  const params = new URLSearchParams(queryString || '');

  // Church Configuration
  if (cleanPath === '/church' && method === 'GET') {
    const { data, error } = await supabase.from('churches').select('*').limit(1).maybeSingle();
    if (error) throw new Error(error.message);
    return { church: data } as T;
  }

  if (cleanPath === '/church' && method === 'PUT') {
    const { data: existing } = await supabase.from('churches').select('id').limit(1).maybeSingle();
    if (!existing?.id) {
      const { data, error } = await supabase.from('churches').insert(body).select().single();
      if (error) throw new Error(error.message);
      return { church: data } as T;
    }
    const { data, error } = await supabase
      .from('churches')
      .update({ ...body, updated_at: new Date().toISOString() })
      .eq('id', existing.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { church: data } as T;
  }

  if (cleanPath === '/church/categories') {
    const churchId = await getChurchId();
    const [ic, ec, f, fa] = await Promise.all([
      supabase.from('income_categories').select('*').eq('church_id', churchId).order('name'),
      supabase.from('expense_categories').select('*').eq('church_id', churchId).order('name'),
      supabase.from('funds').select('*').eq('church_id', churchId).order('name'),
      supabase.from('financial_accounts').select('*').eq('church_id', churchId).order('name'),
    ]);
    return {
      incomeCategories: ic.data || [],
      expenseCategories: ec.data || [],
      funds: f.data || [],
      accounts: fa.data || [],
    } as T;
  }

  // Families & Members
  if (cleanPath === '/families' && method === 'GET') {
    const churchId = await getChurchId();
    let q = supabase.from('families').select('*, members(id)').eq('church_id', churchId).order('family_code');
    const status = params.get('status');
    if (status === 'active' || status === 'inactive') q = q.eq('status', status);
    const search = params.get('q')?.trim().toLowerCase();
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    let rows = (data || []).map((f: Record<string, unknown>) => ({
      ...f,
      member_count: Array.isArray(f.members) ? f.members.length : 0,
    }));
    if (search) {
      rows = rows.filter(
        (r: Record<string, unknown>) =>
          String(r.family_code).toLowerCase().includes(search) ||
          String(r.family_name).toLowerCase().includes(search) ||
          String(r.head_name).toLowerCase().includes(search)
      );
    }
    return { families: rows } as T;
  }

  if (cleanPath === '/families' && method === 'POST') {
    const churchId = await getChurchId();
    const { count } = await supabase.from('families').select('id', { count: 'exact', head: true }).eq('church_id', churchId);
    const familyCode = `FAM-${String((count || 0) + 1).padStart(4, '0')}`;
    const { members, ...famData } = body;
    const { data: fam, error } = await supabase
      .from('families')
      .insert({ ...famData, church_id: churchId, family_code: familyCode })
      .select()
      .single();
    if (error) throw new Error(error.message);
    if (Array.isArray(members) && members.length > 0) {
      await supabase.from('members').insert(
        members.map((m: Record<string, unknown>) => ({ ...m, church_id: churchId, family_id: fam.id }))
      );
    }
    return { family: fam } as T;
  }

  if (cleanPath.startsWith('/families/') && !cleanPath.endsWith('/members') && method === 'GET') {
    const id = cleanPath.split('/')[2];
    const [famRes, memRes, titheRes] = await Promise.all([
      supabase.from('families').select('*').eq('id', id).single(),
      supabase.from('members').select('*').eq('family_id', id).order('created_at'),
      supabase.from('tithe_payments').select('*').eq('family_id', id).order('payment_date', { ascending: false }).limit(24),
    ]);
    if (famRes.error) throw new Error(famRes.error.message);
    const payments = titheRes.data || [];
    const total = payments.filter((p) => p.status === 'posted').reduce((s, p) => s + Number(p.total_amount), 0);
    return {
      family: famRes.data,
      members: memRes.data || [],
      financialProfile: { totalTitheContributions: total.toFixed(2), recentTithePayments: payments },
    } as T;
  }

  if (cleanPath.startsWith('/families/') && !cleanPath.endsWith('/members') && method === 'PUT') {
    const id = cleanPath.split('/')[2];
    const { data, error } = await supabase
      .from('families')
      .update({ ...body, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { family: data } as T;
  }

  if (cleanPath.startsWith('/families/') && !cleanPath.endsWith('/members') && method === 'DELETE') {
    const id = cleanPath.split('/')[2];
    const { error } = await supabase.from('families').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { message: 'Family deleted' } as T;
  }

  if (cleanPath.endsWith('/members') && method === 'POST') {
    const familyId = cleanPath.split('/')[2];
    const churchId = await getChurchId();
    const { data, error } = await supabase
      .from('members')
      .insert({ ...body, church_id: churchId, family_id: familyId })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { member: data } as T;
  }

  // Dashboard Summary
  if (cleanPath === '/reports/summary') {
    const churchId = await getChurchId();
    const [incRes, expRes, accRes] = await Promise.all([
      supabase.from('income_transactions').select('amount, source_type').eq('church_id', churchId).eq('status', 'posted'),
      supabase.from('expenses').select('amount').eq('church_id', churchId).eq('status', 'paid'),
      supabase.from('financial_accounts').select('account_type, current_balance').eq('church_id', churchId),
    ]);
    const inc = incRes.data || [];
    const exp = expRes.data || [];
    const acc = accRes.data || [];
    const totalIncome = inc.reduce((s, r) => s + Number(r.amount), 0);
    const totalExpenses = exp.reduce((s, r) => s + Number(r.amount), 0);
    const cashBalance = acc.filter((a) => a.account_type === 'cash').reduce((s, a) => s + Number(a.current_balance), 0);
    const bankBalance = acc.filter((a) => a.account_type === 'bank').reduce((s, a) => s + Number(a.current_balance), 0);
    return {
      totalIncome: totalIncome.toFixed(2),
      totalExpenses: totalExpenses.toFixed(2),
      netSurplus: (totalIncome - totalExpenses).toFixed(2),
      cashBalance: cashBalance.toFixed(2),
      bankBalance: bankBalance.toFixed(2),
      monthlyTithe: inc.filter((r) => r.source_type === 'tithe').reduce((s, r) => s + Number(r.amount), 0).toFixed(2),
      sundayOffering: inc.filter((r) => r.source_type === 'offering').reduce((s, r) => s + Number(r.amount), 0).toFixed(2),
      otherDonations: inc.filter((r) => r.source_type === 'donation').reduce((s, r) => s + Number(r.amount), 0).toFixed(2),
    } as T;
  }

  // Audit Logs & Users
  if (cleanPath === '/reports/audit-logs') {
    const churchId = await getChurchId();
    const { data } = await supabase.from('audit_logs').select('*').eq('church_id', churchId).order('created_at', { ascending: false }).limit(200);
    return { logs: data || [] } as T;
  }

  if (cleanPath === '/users' && method === 'GET') {
    const churchId = await getChurchId();
    const [uRes, rRes, pRes, rpRes] = await Promise.all([
      supabase.from('users').select('*, roles(name)').eq('church_id', churchId).order('created_at'),
      supabase.from('roles').select('*').eq('church_id', churchId).order('name'),
      supabase.from('permissions').select('*').order('module, code'),
      supabase.from('role_permissions').select('*'),
    ]);
    const users = (uRes.data || []).map((u: Record<string, unknown>) => ({
      ...u,
      role_name: (u.roles as { name?: string } | null)?.name || 'User',
    }));
    const rpList = rpRes.data || [];
    const roles = (rRes.data || []).map((r: Record<string, unknown>) => ({
      ...r,
      permission_ids: rpList.filter((rp) => rp.role_id === r.id).map((rp) => rp.permission_id),
    }));
    return { users, roles, permissions: pRes.data || [] } as T;
  }

  if (cleanPath === '/users' && method === 'POST') {
    const churchId = await getChurchId();
    let authUserId: string | undefined;
    if (body.password) {
      const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
        email: body.email,
        password: body.password,
        options: { data: { full_name: body.full_name, church_id: churchId } },
      });
      if (signUpErr) throw new Error(signUpErr.message);
      authUserId = signUpData.user?.id;
    }
    const { data, error } = await supabase
      .from('users')
      .insert({
        ...(authUserId ? { id: authUserId } : {}),
        church_id: churchId,
        email: body.email,
        full_name: body.full_name,
        role_id: body.role_id,
        password_hash: 'supabase-auth',
        is_active: true,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { user: data } as T;
  }

  if (cleanPath.startsWith('/users/') && !cleanPath.includes('/roles/') && method === 'PUT') {
    const id = cleanPath.split('/')[2];
    const { data, error } = await supabase
      .from('users')
      .update({ ...body, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { user: data } as T;
  }

  if (cleanPath.startsWith('/users/roles/') && cleanPath.endsWith('/permissions') && method === 'PUT') {
    const roleId = cleanPath.split('/')[3];
    const permissionIds: string[] = body.permission_ids || [];
    await supabase.from('role_permissions').delete().eq('role_id', roleId);
    if (permissionIds.length > 0) {
      await supabase.from('role_permissions').insert(
        permissionIds.map((pid) => ({ role_id: roleId, permission_id: pid }))
      );
    }
    return { message: 'Permissions updated' } as T;
  }

  if (cleanPath === '/ledger/funds' && method === 'GET') {
    const churchId = await getChurchId();
    const [{ data: funds }, { data: inc }, { data: exp }, { data: ftx }] = await Promise.all([
      supabase.from('funds').select('*').eq('church_id', churchId).order('code'),
      supabase.from('income_transactions').select('fund_id, amount').eq('church_id', churchId).eq('status', 'posted'),
      supabase.from('expenses').select('fund_id, amount').eq('church_id', churchId).eq('status', 'paid'),
      supabase.from('fund_transactions').select('fund_id, transaction_type, amount').eq('church_id', churchId),
    ]);
    return {
      funds: (funds || []).map((f) => {
        const totalIncome = (inc || []).filter((i) => i.fund_id === f.id).reduce((s, i) => s + Number(i.amount), 0);
        const totalExpense = (exp || []).filter((e) => e.fund_id === f.id).reduce((s, e) => s + Number(e.amount), 0);
        const transferIn = (ftx || []).filter((t) => t.fund_id === f.id && t.transaction_type === 'transfer_in').reduce((s, t) => s + Number(t.amount), 0);
        const transferOut = (ftx || []).filter((t) => t.fund_id === f.id && t.transaction_type === 'transfer_out').reduce((s, t) => s + Number(t.amount), 0);
        const current = Number(f.opening_balance || 0) + totalIncome - totalExpense + transferIn - transferOut;
        return {
          ...f,
          total_income: totalIncome.toFixed(2),
          total_expense: totalExpense.toFixed(2),
          current_balance: current.toFixed(2),
        };
      }),
    } as T;
  }

  if (cleanPath === '/ledger/funds' && method === 'POST') {
    const churchId = await getChurchId();
    const { data, error } = await supabase
      .from('funds')
      .insert({
        church_id: churchId,
        name: body.name,
        code: String(body.code).toUpperCase(),
        description: body.description || null,
        is_restricted: Boolean(body.is_restricted),
        opening_balance: Number(body.opening_balance || 0),
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { fund: data } as T;
  }

  if (cleanPath.startsWith('/ledger/funds/') && !cleanPath.endsWith('/transfer') && method === 'PUT') {
    const id = cleanPath.split('/')[3];
    const { data, error } = await supabase
      .from('funds')
      .update({
        name: body.name,
        code: String(body.code).toUpperCase(),
        description: body.description || null,
        is_restricted: Boolean(body.is_restricted),
        opening_balance: Number(body.opening_balance || 0),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { fund: data } as T;
  }

  if (cleanPath.startsWith('/ledger/funds/') && !cleanPath.endsWith('/transfer') && method === 'DELETE') {
    const id = cleanPath.split('/')[3];
    const { error } = await supabase.from('funds').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { message: 'Fund deleted' } as T;
  }

  if (cleanPath === '/ledger/funds/transfer' && method === 'POST') {
    const churchId = await getChurchId();
    const userId = await ensurePublicUser(churchId);
    const { from_fund_id, to_fund_id, amount, transfer_date, description } = body;
    if (from_fund_id === to_fund_id) throw new Error('Source and destination funds must be different');
    const { error } = await supabase.from('fund_transactions').insert([
      {
        church_id: churchId,
        fund_id: from_fund_id,
        transaction_type: 'transfer_out',
        amount: Number(amount),
        transaction_date: transfer_date,
        description: description || 'Fund transfer out',
        created_by: userId,
      },
      {
        church_id: churchId,
        fund_id: to_fund_id,
        transaction_type: 'transfer_in',
        amount: Number(amount),
        transaction_date: transfer_date,
        description: description || 'Fund transfer in',
        created_by: userId,
      },
    ]);
    if (error) throw new Error(error.message);
    return { message: 'Fund transfer recorded' } as T;
  }

  if (cleanPath === '/ledger/accounts') {
    const churchId = await getChurchId();
    const { data } = await supabase.from('financial_accounts').select('*').eq('church_id', churchId).order('name');
    return { accounts: data || [] } as T;
  }

  if (cleanPath === '/ledger/journal-entries') {
    const churchId = await getChurchId();
    const { data } = await supabase.from('journal_entries').select('*').eq('church_id', churchId).order('entry_date', { ascending: false });
    return { entries: data || [] } as T;
  }

  if (cleanPath === '/ledger/accounts/transfer' && method === 'POST') {
    const { from_account_id, to_account_id, amount } = body;
    const { data: fromAcc } = await supabase.from('financial_accounts').select('current_balance').eq('id', from_account_id).single();
    const { data: toAcc } = await supabase.from('financial_accounts').select('current_balance').eq('id', to_account_id).single();
    await supabase.from('financial_accounts').update({ current_balance: Number(fromAcc?.current_balance || 0) - Number(amount) }).eq('id', from_account_id);
    await supabase.from('financial_accounts').update({ current_balance: Number(toAcc?.current_balance || 0) + Number(amount) }).eq('id', to_account_id);
    return { message: 'Transfer completed' } as T;
  }

  // Tithe
  if (cleanPath === '/tithe/dashboard') {
    const churchId = await getChurchId();
    const year = Number(params.get('year')) || new Date().getFullYear();
    const month = Number(params.get('month')) || new Date().getMonth() + 1;
    const { count: totalFamilies } = await supabase
      .from('families')
      .select('id', { count: 'exact', head: true })
      .eq('church_id', churchId)
      .eq('status', 'active');

    const { data: period } = await supabase
      .from('tithe_periods')
      .select('id')
      .eq('church_id', churchId)
      .eq('year', year)
      .eq('month', month)
      .maybeSingle();

    let totalCollected = 0;
    const familySet = new Set<string>();
    const partialSet = new Set<string>();

    if (period?.id) {
      const { data: allocs } = await supabase
        .from('tithe_allocations')
        .select('family_id, allocated_amount, allocation_status')
        .eq('church_id', churchId)
        .eq('tithe_period_id', period.id);

      for (const a of allocs || []) {
        totalCollected += Number(a.allocated_amount);
        familySet.add(a.family_id);
        if (a.allocation_status === 'partial') partialSet.add(a.family_id);
      }
    }

    const totalFam = totalFamilies || 0;
    return {
      totalCollectedThisMonth: totalCollected.toFixed(2),
      totalFamilies: totalFam,
      familiesWithPayments: familySet.size,
      familiesWithoutPayments: Math.max(0, totalFam - familySet.size),
      partialPayments: partialSet.size,
    } as T;
  }

  if (cleanPath === '/tithe/register') {
    const churchId = await getChurchId();
    const year = Number(params.get('year')) || new Date().getFullYear();
    let { data: periods } = await supabase.from('tithe_periods').select('*').eq('church_id', churchId).eq('year', year).order('month');
    if (!periods || periods.length === 0) {
      let { data: fp } = await supabase.from('financial_periods').select('id').eq('church_id', churchId).eq('name', `FY ${year}`).maybeSingle();
      if (!fp) {
        const { data: newFp } = await supabase.from('financial_periods').insert({ church_id: churchId, name: `FY ${year}`, start_date: `${year}-01-01`, end_date: `${year}-12-31` }).select('id').single();
        fp = newFp;
      }
      if (fp) {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        await supabase.from('tithe_periods').insert(
          months.map((m, idx) => ({ church_id: churchId, financial_period_id: fp!.id, year, month: idx + 1, label: `${m} ${year}` }))
        );
        const res = await supabase.from('tithe_periods').select('*').eq('church_id', churchId).eq('year', year).order('month');
        periods = res.data;
      }
    }
    const { data: families } = await supabase.from('families').select('id, family_code, family_name, head_name').eq('church_id', churchId).eq('status', 'active').order('family_code');
    const periodIds = (periods || []).map((p) => p.id);
    const { data: allocs } = periodIds.length
      ? await supabase
          .from('tithe_allocations')
          .select('family_id, tithe_period_id, allocated_amount, allocation_status')
          .eq('church_id', churchId)
          .in('tithe_period_id', periodIds)
      : { data: [] };

    const allocMap = new Map<string, { amount: number; status: string }>();
    for (const a of allocs || []) {
      const key = `${a.family_id}:${a.tithe_period_id}`;
      const prev = allocMap.get(key) || { amount: 0, status: 'pending' };
      allocMap.set(key, {
        amount: prev.amount + Number(a.allocated_amount),
        status: a.allocation_status === 'paid' ? 'paid' : prev.status === 'paid' ? 'paid' : a.allocation_status,
      });
    }

    const rows = (families || []).map((f) => ({
      ...f,
      months: (periods || []).map((p) => {
        const cell = allocMap.get(`${f.id}:${p.id}`);
        return {
          tithe_period_id: p.id,
          month: p.month,
          status: cell?.status || 'pending',
          amount: cell ? cell.amount.toFixed(2) : '0.00',
        };
      }),
    }));
    return { year, periods: periods || [], rows } as T;
  }

  if (cleanPath === '/tithe/payments' && method === 'GET') {
    const churchId = await getChurchId();
    const { data } = await supabase
      .from('tithe_payments')
      .select('*, families(family_name, family_code)')
      .eq('church_id', churchId)
      .order('payment_date', { ascending: false })
      .limit(50);
    return { payments: data || [] } as T;
  }

  if (cleanPath.startsWith('/tithe/payments/') && method === 'DELETE') {
    const id = cleanPath.split('/')[3];
    const { data: pay } = await supabase.from('tithe_payments').select('receipt_number').eq('id', id).maybeSingle();
    if (pay?.receipt_number) {
      await supabase.from('income_transactions').delete().eq('income_reference', pay.receipt_number);
    }
    const { error } = await supabase.from('tithe_payments').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { message: 'Tithe payment deleted' } as T;
  }

  if (cleanPath === '/tithe/payments' && method === 'POST') {
    const churchId = await getChurchId();
    const userId = await ensurePublicUser(churchId);
    const { count } = await supabase.from('tithe_payments').select('id', { count: 'exact', head: true }).eq('church_id', churchId);
    const receiptNumber = `TIT-${new Date(body.payment_date).getFullYear()}-${String((count || 0) + 1).padStart(4, '0')}`;
    const { data: pay, error } = await supabase.from('tithe_payments').insert({
      church_id: churchId,
      family_id: body.family_id,
      receipt_number: receiptNumber,
      payment_date: body.payment_date,
      total_amount: body.total_amount,
      payment_method: body.payment_method,
      reference_number: body.reference_number || null,
      financial_account_id: body.financial_account_id,
      fund_id: body.fund_id,
      received_by: userId,
      remarks: body.remarks || null,
    }).select().single();
    if (error) throw new Error(error.message);
    if (Array.isArray(body.allocations)) {
      await supabase.from('tithe_allocations').insert(
        body.allocations.map((a: Record<string, unknown>) => ({
          church_id: churchId,
          tithe_payment_id: pay.id,
          tithe_period_id: a.tithe_period_id,
          family_id: body.family_id,
          allocated_amount: a.allocated_amount,
          allocation_status: a.allocation_status || 'paid',
        }))
      );
    }

    const { data: cat } = await supabase
      .from('income_categories')
      .select('id')
      .eq('church_id', churchId)
      .eq('name', 'Monthly Tithe')
      .maybeSingle();

    if (cat?.id) {
      await supabase.from('income_transactions').insert({
        church_id: churchId,
        income_reference: receiptNumber,
        transaction_date: body.payment_date,
        source_type: 'tithe',
        income_category_id: cat.id,
        amount: body.total_amount,
        payment_method: body.payment_method,
        reference_number: body.reference_number || null,
        financial_account_id: body.financial_account_id,
        fund_id: body.fund_id,
        entered_by: userId,
        remarks: body.remarks || 'Monthly Tithe',
      });
    }

    const { data: acc } = await supabase
      .from('financial_accounts')
      .select('current_balance')
      .eq('id', body.financial_account_id)
      .maybeSingle();
    if (acc) {
      await supabase
        .from('financial_accounts')
        .update({ current_balance: Number(acc.current_balance || 0) + Number(body.total_amount) })
        .eq('id', body.financial_account_id);
    }

    if (body.send_email !== false) {
      const [{ data: fam }, { data: ch }] = await Promise.all([
        supabase.from('families').select('family_name, email').eq('id', body.family_id).maybeSingle(),
        supabase.from('churches').select('name, currency').eq('id', churchId).maybeSingle(),
      ]);
      if (fam?.email) {
        supabase.functions
          .invoke('send-tithe-receipt', {
            body: {
              to: fam.email,
              family_name: fam.family_name,
              church_name: ch?.name || 'Church',
              receipt_number: receiptNumber,
              amount: Number(body.total_amount).toFixed(2),
              currency: ch?.currency || 'USD',
              payment_date: body.payment_date,
              payment_method: body.payment_method,
            },
          })
          .catch(() => {});
      }
    }

    return { payment: pay } as T;
  }

  // Offerings
  if (cleanPath === '/offerings' && method === 'GET') {
    const churchId = await getChurchId();
    const { data } = await supabase.from('offering_sessions').select('*, offering_collections(*)').eq('church_id', churchId).order('offering_date', { ascending: false });
    const offerings = (data || []).map((o: Record<string, unknown>) => {
      const col = Array.isArray(o.offering_collections) ? o.offering_collections[0] : o.offering_collections;
      return { ...o, total_amount: (col as { total_amount?: string } | null)?.total_amount || '0.00' };
    });
    return { offerings } as T;
  }

  if (cleanPath === '/offerings' && method === 'POST') {
    const churchId = await getChurchId();
    const userId = await ensurePublicUser(churchId);
    const { count } = await supabase.from('offering_sessions').select('id', { count: 'exact', head: true }).eq('church_id', churchId);
    const ref = `OFF-${new Date(body.offering_date).getFullYear()}-${String((count || 0) + 1).padStart(4, '0')}`;
    const total = Number(body.cash_amount || 0) + Number(body.bank_transfer_amount || 0) + Number(body.cheque_amount || 0) + Number(body.other_amount || 0);
    const { data: os, error } = await supabase.from('offering_sessions').insert({
      church_id: churchId,
      session_reference: ref,
      offering_date: body.offering_date,
      service_type: body.service_type,
      service_name: body.service_name,
      collector_name: body.collector_name,
      remarks: body.remarks || null,
      created_by: userId,
    }).select().single();
    if (error) throw new Error(error.message);
    await supabase.from('offering_collections').insert({
      church_id: churchId,
      offering_session_id: os.id,
      cash_amount: body.cash_amount || 0,
      bank_transfer_amount: body.bank_transfer_amount || 0,
      cheque_amount: body.cheque_amount || 0,
      other_amount: body.other_amount || 0,
      total_amount: total,
      financial_account_id: body.financial_account_id,
      fund_id: body.fund_id,
    });
    return { offering: os } as T;
  }

  if (cleanPath.startsWith('/offerings/') && cleanPath.endsWith('/verify') && method === 'POST') {
    const id = cleanPath.split('/')[2];
    const churchId = await getChurchId();
    const userId = await ensurePublicUser(churchId);
    const { data: sess } = await supabase
      .from('offering_sessions')
      .select('*, offering_collections(*)')
      .eq('id', id)
      .single();

    await supabase.from('offering_sessions').update({ status: 'posted', verified_at: new Date().toISOString() }).eq('id', id);

    const col = Array.isArray(sess?.offering_collections) ? sess.offering_collections[0] : sess?.offering_collections;
    if (sess && col) {
      const { data: cat } = await supabase
        .from('income_categories')
        .select('id')
        .eq('church_id', churchId)
        .eq('name', 'Sunday Offerings')
        .maybeSingle();

      if (cat?.id) {
        await supabase.from('income_transactions').insert({
          church_id: churchId,
          income_reference: sess.session_reference,
          transaction_date: sess.offering_date,
          source_type: 'offering',
          income_category_id: cat.id,
          amount: col.total_amount,
          payment_method: 'Mixed',
          financial_account_id: col.financial_account_id,
          fund_id: col.fund_id,
          entered_by: userId,
          remarks: `Sunday Offering: ${sess.service_name}`,
        });
      }

      const { data: acc } = await supabase
        .from('financial_accounts')
        .select('current_balance')
        .eq('id', col.financial_account_id)
        .maybeSingle();
      if (acc) {
        await supabase
          .from('financial_accounts')
          .update({ current_balance: Number(acc.current_balance || 0) + Number(col.total_amount) })
          .eq('id', col.financial_account_id);
      }
    }

    return { message: 'Offering verified and posted' } as T;
  }

  if (cleanPath.startsWith('/offerings/') && !cleanPath.endsWith('/verify') && method === 'DELETE') {
    const id = cleanPath.split('/')[2];
    const { data: sess } = await supabase.from('offering_sessions').select('session_reference').eq('id', id).maybeSingle();
    if (sess?.session_reference) {
      await supabase.from('income_transactions').delete().eq('income_reference', sess.session_reference);
    }
    const { error } = await supabase.from('offering_sessions').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { message: 'Offering deleted' } as T;
  }

  // Donations & Income Register
  if (cleanPath === '/donations' && method === 'GET') {
    const churchId = await getChurchId();
    const { data } = await supabase.from('income_transactions').select('*').eq('church_id', churchId).eq('source_type', 'donation').order('transaction_date', { ascending: false });
    return { donations: data || [] } as T;
  }

  if (cleanPath === '/donations' && method === 'POST') {
    const churchId = await getChurchId();
    const userId = await ensurePublicUser(churchId);
    const { count } = await supabase.from('income_transactions').select('id', { count: 'exact', head: true }).eq('church_id', churchId).eq('source_type', 'donation');
    const ref = `DON-${new Date(body.transaction_date).getFullYear()}-${String((count || 0) + 1).padStart(4, '0')}`;
    const { data, error } = await supabase.from('income_transactions').insert({
      church_id: churchId,
      income_reference: ref,
      transaction_date: body.transaction_date,
      source_type: 'donation',
      income_category_id: body.income_category_id,
      is_anonymous: Boolean(body.is_anonymous),
      amount: body.amount,
      payment_method: body.payment_method,
      financial_account_id: body.financial_account_id,
      fund_id: body.fund_id,
      entered_by: userId,
      remarks: body.remarks || null,
    }).select().single();
    if (error) throw new Error(error.message);
    return { donation: data } as T;
  }

  if (cleanPath.startsWith('/donations/') && !cleanPath.endsWith('/income-register') && method === 'DELETE') {
    const id = cleanPath.split('/')[2];
    const { error } = await supabase.from('income_transactions').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { message: 'Donation deleted' } as T;
  }

  if (cleanPath === '/donations/income-register') {
    const churchId = await getChurchId();
    const { data } = await supabase.from('income_transactions').select('*').eq('church_id', churchId).order('transaction_date', { ascending: false });
    return { income: data || [] } as T;
  }

  // Expenses
  if (cleanPath === '/expenses' && method === 'GET') {
    const churchId = await getChurchId();
    let q = supabase.from('expenses').select('*').eq('church_id', churchId).order('expense_date', { ascending: false });
    const status = params.get('status');
    if (status && status !== 'all') q = q.eq('status', status);
    const { data } = await q;
    return { expenses: data || [] } as T;
  }

  if (cleanPath === '/expenses' && method === 'POST') {
    const churchId = await getChurchId();
    const userId = await ensurePublicUser(churchId);
    const { count } = await supabase.from('expenses').select('id', { count: 'exact', head: true }).eq('church_id', churchId);
    const code = `EXP-${new Date(body.expense_date).getFullYear()}-${String((count || 0) + 1).padStart(4, '0')}`;
    const { data, error } = await supabase.from('expenses').insert({
      church_id: churchId,
      expense_code: code,
      expense_date: body.expense_date,
      expense_category_id: body.expense_category_id,
      description: body.description,
      vendor_or_recipient: body.vendor_or_recipient,
      amount: body.amount,
      fund_id: body.fund_id,
      financial_account_id: body.financial_account_id || null,
      invoice_number: body.invoice_number || null,
      status: body.submit_immediately ? 'pending_approval' : 'draft',
      entered_by: userId,
    }).select().single();
    if (error) throw new Error(error.message);
    return { expense: data } as T;
  }

  if (cleanPath.startsWith('/expenses/') && !cleanPath.endsWith('/approve') && !cleanPath.endsWith('/reject') && !cleanPath.endsWith('/pay') && method === 'DELETE') {
    const id = cleanPath.split('/')[2];
    const { error } = await supabase.from('expenses').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { message: 'Expense deleted' } as T;
  }

  if (cleanPath.startsWith('/expenses/') && cleanPath.endsWith('/approve') && method === 'POST') {
    const id = cleanPath.split('/')[2];
    await supabase.from('expenses').update({ status: 'approved' }).eq('id', id);
    return { message: 'Expense approved' } as T;
  }

  if (cleanPath.startsWith('/expenses/') && cleanPath.endsWith('/reject') && method === 'POST') {
    const id = cleanPath.split('/')[2];
    await supabase.from('expenses').update({ status: 'rejected', rejection_reason: body.reason }).eq('id', id);
    return { message: 'Expense rejected' } as T;
  }

  if (cleanPath.startsWith('/expenses/') && cleanPath.endsWith('/pay') && method === 'POST') {
    const id = cleanPath.split('/')[2];
    await supabase.from('expenses').update({ status: 'paid', paid_at: new Date().toISOString() }).eq('id', id);
    return { message: 'Expense marked as paid' } as T;
  }

  throw new Error(`Unsupported endpoint in Supabase mode: ${method} ${cleanPath}`);
}
