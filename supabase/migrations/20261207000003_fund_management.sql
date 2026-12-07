-- Fund Transactions & Additional Default Funds
CREATE TABLE IF NOT EXISTS fund_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES churches(id) ON DELETE CASCADE,
    fund_id UUID NOT NULL REFERENCES funds(id) ON DELETE CASCADE,
    transaction_type VARCHAR(30) NOT NULL CHECK (transaction_type IN ('opening', 'income', 'expense', 'transfer_in', 'transfer_out')),
    amount NUMERIC(15, 2) NOT NULL CHECK (amount >= 0),
    reference_type VARCHAR(50),
    reference_id UUID,
    description TEXT,
    transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fund_transactions_fund ON fund_transactions(fund_id);

DO $$
DECLARE
  v_church_id UUID;
BEGIN
  FOR v_church_id IN SELECT id FROM churches LOOP
    INSERT INTO funds (church_id, name, code, is_restricted, opening_balance) VALUES
      (v_church_id, 'General Fund', 'GEN', FALSE, 0.00),
      (v_church_id, 'Building Fund', 'BLD', TRUE, 0.00),
      (v_church_id, 'Mission Fund', 'MIS', TRUE, 0.00),
      (v_church_id, 'Charity Fund', 'CHR', TRUE, 0.00),
      (v_church_id, 'Youth Ministry Fund', 'YTH', TRUE, 0.00),
      (v_church_id, 'Festival Fund', 'FST', FALSE, 0.00)
    ON CONFLICT (church_id, code) DO NOTHING;
  END LOOP;
END $$;

GRANT ALL ON fund_transactions TO anon, authenticated;
