-- Authentication & RBAC Tables: profiles, user_roles, church_memberships
CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(50),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS church_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES churches(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (church_id, user_id)
);

CREATE TABLE IF NOT EXISTS user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES churches(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (church_id, user_id, role_id)
);

-- Seed the 5 application roles for existing churches
DO $$
DECLARE
  v_church_id UUID;
BEGIN
  FOR v_church_id IN SELECT id FROM churches LOOP
    INSERT INTO roles (church_id, name, description, is_system) VALUES
      (v_church_id, 'Super Admin', 'Full system access', TRUE),
      (v_church_id, 'Secretary', 'Manage families, members, income and expenses', TRUE),
      (v_church_id, 'Treasurer', 'Record and approve financial transactions', TRUE),
      (v_church_id, 'Pastor', 'View dashboard and authorized financial summaries', TRUE),
      (v_church_id, 'Auditor / Committee Viewer', 'Read-only access to reports and audit logs', TRUE)
    ON CONFLICT (church_id, name) DO NOTHING;
  END LOOP;
END $$;

GRANT ALL ON profiles, church_memberships, user_roles TO anon, authenticated;
