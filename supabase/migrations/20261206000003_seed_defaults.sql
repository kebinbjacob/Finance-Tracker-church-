-- Seed default church, funds, accounts, categories, and FY 2026 period (idempotent)
DO $$
DECLARE
  v_church_id UUID;
BEGIN
  SELECT id INTO v_church_id FROM churches LIMIT 1;

  IF v_church_id IS NULL THEN
    INSERT INTO churches (
      name, address, phone, email, currency, financial_year_start_month,
      timezone, receipt_prefix, receipt_footer
    ) VALUES (
      'Grace Community Church',
      '120 Faith Avenue, Springfield',
      '+1 (555) 234-5678',
      'office@gracechurch.org',
      'USD',
      1,
      'UTC',
      'GCC',
      'Thank you for your faithful stewardship and generosity.'
    ) RETURNING id INTO v_church_id;

    INSERT INTO funds (church_id, name, code, is_restricted, opening_balance) VALUES
      (v_church_id, 'General Fund', 'GEN', FALSE, 0.00),
      (v_church_id, 'Building Fund', 'BLD', TRUE, 0.00),
      (v_church_id, 'Mission Fund', 'MIS', TRUE, 0.00),
      (v_church_id, 'Charity Fund', 'CHR', TRUE, 0.00);

    INSERT INTO financial_accounts (church_id, name, account_type, opening_balance, current_balance) VALUES
      (v_church_id, 'Main Cash Account', 'cash', 0.00, 0.00),
      (v_church_id, 'Church Bank Account', 'bank', 0.00, 0.00);

    INSERT INTO income_categories (church_id, name, is_system) VALUES
      (v_church_id, 'Monthly Tithe', TRUE),
      (v_church_id, 'Sunday Offerings', TRUE),
      (v_church_id, 'General Donation', TRUE),
      (v_church_id, 'Building Contribution', TRUE),
      (v_church_id, 'Mission Contribution', TRUE),
      (v_church_id, 'Other Income', TRUE);

    INSERT INTO expense_categories (church_id, name, is_system) VALUES
      (v_church_id, 'Electricity', TRUE),
      (v_church_id, 'Water', TRUE),
      (v_church_id, 'Maintenance', TRUE),
      (v_church_id, 'Salary and Allowances', TRUE),
      (v_church_id, 'Church Events', TRUE),
      (v_church_id, 'Transportation', TRUE),
      (v_church_id, 'Stationery', TRUE),
      (v_church_id, 'Charity Expenses', TRUE),
      (v_church_id, 'Construction', TRUE),
      (v_church_id, 'Equipment', TRUE),
      (v_church_id, 'Other Expenses', TRUE);

    INSERT INTO financial_periods (church_id, name, start_date, end_date) VALUES
      (v_church_id, 'FY 2026', '2026-01-01', '2026-12-31');
  END IF;
END $$;
