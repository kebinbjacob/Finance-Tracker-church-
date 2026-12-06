import bcrypt from 'bcryptjs';
import { query, withTransaction } from './index.js';

const SYSTEM_PERMISSIONS = [
  { code: 'dashboard.view', module: 'Dashboard', description: 'View financial dashboard' },
  { code: 'families.manage', module: 'Families', description: 'Create and edit families and members' },
  { code: 'families.view', module: 'Families', description: 'View families and contribution history' },
  { code: 'tithe.manage', module: 'Tithe', description: 'Record and allocate monthly tithes' },
  { code: 'tithe.reverse', module: 'Tithe', description: 'Reverse posted tithe payments' },
  { code: 'offerings.manage', module: 'Offerings', description: 'Record and verify Sunday offerings' },
  { code: 'donations.manage', module: 'Donations', description: 'Record donations and contributions' },
  { code: 'income.view', module: 'Income', description: 'View centralized income register' },
  { code: 'expenses.create', module: 'Expenses', description: 'Create and submit expenses' },
  { code: 'expenses.approve', module: 'Expenses', description: 'Approve or reject expenses' },
  { code: 'expenses.pay', module: 'Expenses', description: 'Mark approved expenses as paid' },
  { code: 'funds.manage', module: 'Funds', description: 'Manage church funds and balances' },
  { code: 'accounts.manage', module: 'Accounts', description: 'Manage cash and bank accounts' },
  { code: 'ledger.manage', module: 'Accounting', description: 'Manage chart of accounts and journal entries' },
  { code: 'reports.view', module: 'Reports', description: 'View and export financial reports' },
  { code: 'audit.view', module: 'Audit', description: 'View audit logs' },
  { code: 'users.manage', module: 'Users', description: 'Manage users and roles' },
  { code: 'church.configure', module: 'Settings', description: 'Configure church settings' },
];

export async function seedDevelopmentData(): Promise<void> {
  if (process.env.NODE_ENV === 'production') return;

  const existingChurch = await query<{ id: string }>('SELECT id FROM churches LIMIT 1');
  if (existingChurch.rows.length > 0) {
    return;
  }

  await withTransaction(async (tx) => {
    for (const perm of SYSTEM_PERMISSIONS) {
      await tx.query(
        `INSERT INTO permissions (code, module, description)
         VALUES ($1, $2, $3)
         ON CONFLICT (code) DO NOTHING`,
        [perm.code, perm.module, perm.description]
      );
    }

    const churchRes = await tx.query<{ id: string }>(
      `INSERT INTO churches (
        name, address, phone, email, currency, financial_year_start_month,
        timezone, receipt_prefix, receipt_footer, bank_account_info, signature_details
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb)
      RETURNING id`,
      [
        'Grace Community Church',
        '120 Faith Avenue, Springfield',
        '+1 (555) 234-5678',
        'office@gracechurch.org',
        'USD',
        1,
        'America/New_York',
        'GCC',
        'Thank you for your faithful stewardship and generosity.',
        JSON.stringify({ bankName: 'First National Bank', accountName: 'Grace Community Church', accountNumber: '****4821' }),
        JSON.stringify({ authorizedBy: 'Rev. Thomas Anderson', title: 'Senior Pastor' }),
      ]
    );
    const churchId = churchRes.rows[0].id;

    const roleNames = [
      { name: 'Super Admin', description: 'Complete application access' },
      { name: 'Church Secretary', description: 'Manage families, members, income and expenses' },
      { name: 'Treasurer', description: 'Record and review financial transactions and approvals' },
      { name: 'Accountant', description: 'Manage ledger and financial statements' },
      { name: 'Pastor', description: 'Access dashboard and financial summaries' },
      { name: 'Auditor', description: 'Read-only access to reports and audit logs' },
    ];

    const roleMap: Record<string, string> = {};
    for (const r of roleNames) {
      const rRes = await tx.query<{ id: string }>(
        `INSERT INTO roles (church_id, name, description, is_system)
         VALUES ($1, $2, $3, TRUE) RETURNING id`,
        [churchId, r.name, r.description]
      );
      roleMap[r.name] = rRes.rows[0].id;
    }

    const allPerms = await tx.query<{ id: string; code: string }>('SELECT id, code FROM permissions');
    for (const p of allPerms.rows) {
      await tx.query(
        'INSERT INTO role_permissions (role_id, permission_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [roleMap['Super Admin'], p.id]
      );
    }

    const passwordHash = await bcrypt.hash('Admin@123', 10);
    await tx.query(
      `INSERT INTO users (church_id, role_id, email, password_hash, full_name, phone)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [churchId, roleMap['Super Admin'], 'admin@gracechurch.org', passwordHash, 'System Administrator', '+1 (555) 000-0001']
    );

    const defaultFunds = [
      { name: 'General Fund', code: 'GEN', is_restricted: false },
      { name: 'Building Fund', code: 'BLD', is_restricted: true },
      { name: 'Mission Fund', code: 'MIS', is_restricted: true },
      { name: 'Charity Fund', code: 'CHR', is_restricted: true },
    ];
    for (const f of defaultFunds) {
      await tx.query(
        `INSERT INTO funds (church_id, name, code, is_restricted, opening_balance)
         VALUES ($1, $2, $3, $4, 0.00)`,
        [churchId, f.name, f.code, f.is_restricted]
      );
    }

    await tx.query(
      `INSERT INTO financial_accounts (church_id, name, account_type, opening_balance, current_balance)
       VALUES ($1, 'Main Cash Account', 'cash', 0.00, 0.00),
              ($1, 'Church Bank Account', 'bank', 0.00, 0.00)`,
      [churchId]
    );

    const incomeCats = ['Monthly Tithe', 'Sunday Offerings', 'General Donation', 'Building Contribution', 'Mission Contribution', 'Other Income'];
    for (const name of incomeCats) {
      await tx.query(
        'INSERT INTO income_categories (church_id, name, is_system) VALUES ($1, $2, TRUE)',
        [churchId, name]
      );
    }

    const expenseCats = ['Electricity', 'Water', 'Maintenance', 'Salary and Allowances', 'Church Events', 'Transportation', 'Stationery', 'Charity Expenses', 'Construction', 'Equipment', 'Other Expenses'];
    for (const name of expenseCats) {
      await tx.query(
        'INSERT INTO expense_categories (church_id, name, is_system) VALUES ($1, $2, TRUE)',
        [churchId, name]
      );
    }

    await tx.query(
      `INSERT INTO financial_periods (church_id, name, start_date, end_date)
       VALUES ($1, 'FY 2026', '2026-01-01', '2026-12-31')`,
      [churchId]
    );

    const sampleFamilies = [
      {
        code: 'FAM-0001',
        name: 'John & Mary Matthews',
        head: 'John Matthews',
        phone: '+1 (555) 101-2020',
        house: 'Bethel Villa',
        address: '42 Oak Street, Springfield',
        email: 'john.matthews@example.com',
        members: [
          { name: 'John Matthews', rel: 'Head', dob: '1978-05-14' },
          { name: 'Mary Matthews', rel: 'Spouse', dob: '1980-09-22' },
          { name: 'Daniel Matthews', rel: 'Son', dob: '2008-03-10' },
        ],
      },
      {
        code: 'FAM-0002',
        name: 'David & Sarah Samuel',
        head: 'David Samuel',
        phone: '+1 (555) 303-4040',
        house: 'Grace Cottage',
        address: '18 Maple Lane, Springfield',
        email: 'david.samuel@example.com',
        members: [
          { name: 'David Samuel', rel: 'Head', dob: '1985-11-02' },
          { name: 'Sarah Samuel', rel: 'Spouse', dob: '1987-07-19' },
        ],
      },
      {
        code: 'FAM-0003',
        name: 'Grace Thomas Family',
        head: 'Grace Thomas',
        phone: '+1 (555) 505-6060',
        house: 'Shalom Home',
        address: '95 Pine Road, Springfield',
        email: null,
        members: [
          { name: 'Grace Thomas', rel: 'Head', dob: '1965-01-30' },
        ],
      },
    ];

    for (const fam of sampleFamilies) {
      const fRes = await tx.query<{ id: string }>(
        `INSERT INTO families (church_id, family_code, family_name, head_name, contact_number, house_name, address, email)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [churchId, fam.code, fam.name, fam.head, fam.phone, fam.house, fam.address, fam.email]
      );
      for (const m of fam.members) {
        await tx.query(
          `INSERT INTO members (church_id, family_id, member_name, relationship, date_of_birth)
           VALUES ($1, $2, $3, $4, $5::date)`,
          [churchId, fRes.rows[0].id, m.name, m.rel, m.dob]
        );
      }
    }

    console.log('Development seed data initialized (admin@gracechurch.org / Admin@123)');
  });
}
