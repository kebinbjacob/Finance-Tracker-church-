import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const memberSchema = z.object({
  member_name: z.string().min(2).max(255),
  relationship: z.string().min(1).max(100),
  date_of_birth: z.string().optional().nullable(),
  contact_details: z.string().optional().nullable(),
  status: z.enum(['active', 'inactive']).default('active'),
});

const familySchema = z.object({
  family_name: z.string().min(2).max(255),
  head_name: z.string().min(2).max(255),
  contact_number: z.string().min(3).max(50),
  address: z.string().optional().nullable(),
  house_name: z.string().optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal('')),
  registration_date: z.string().optional(),
  status: z.enum(['active', 'inactive']).default('active'),
  members: z.array(memberSchema).optional(),
});

router.get('/', requirePermission('families.view'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const q = String(req.query.q || '').trim();
  const status = String(req.query.status || 'all');

  const params: unknown[] = [churchId];
  let whereClause = 'WHERE f.church_id = $1';

  if (status === 'active' || status === 'inactive') {
    params.push(status);
    whereClause += ` AND f.status = $${params.length}`;
  }

  if (q) {
    params.push(`%${q}%`);
    const idx = params.length;
    whereClause += ` AND (
      f.family_code ILIKE $${idx}
      OR f.family_name ILIKE $${idx}
      OR f.head_name ILIKE $${idx}
      OR EXISTS (
        SELECT 1 FROM members m
        WHERE m.family_id = f.id AND m.member_name ILIKE $${idx}
      )
    )`;
  }

  const result = await query(
    `SELECT f.*,
            (SELECT COUNT(*)::int FROM members m WHERE m.family_id = f.id) AS member_count
     FROM families f
     ${whereClause}
     ORDER BY f.family_code ASC`,
    params
  );

  res.json({ families: result.rows });
});

router.post('/', requirePermission('families.manage'), async (req: Request, res: Response): Promise<void> => {
  const parsed = familySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const churchId = req.user!.churchId;

  const created = await withTransaction(async (tx) => {
    const countRes = await tx.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM families WHERE church_id = $1',
      [churchId]
    );
    const nextNum = Number(countRes.rows[0]?.count || '0') + 1;
    const familyCode = `FAM-${String(nextNum).padStart(4, '0')}`;

    const famRes = await tx.query<{ id: string }>(
      `INSERT INTO families (
        church_id, family_code, family_name, head_name, contact_number,
        address, house_name, email, registration_date, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9::date, CURRENT_DATE), $10)
      RETURNING *`,
      [
        churchId,
        familyCode,
        d.family_name,
        d.head_name,
        d.contact_number,
        d.address ?? null,
        d.house_name ?? null,
        d.email || null,
        d.registration_date || null,
        d.status,
      ]
    );
    const family = famRes.rows[0];

    if (d.members && d.members.length > 0) {
      for (const m of d.members) {
        await tx.query(
          `INSERT INTO members (church_id, family_id, member_name, relationship, date_of_birth, contact_details, status)
           VALUES ($1, $2, $3, $4, $5::date, $6, $7)`,
          [
            churchId,
            family.id,
            m.member_name,
            m.relationship,
            m.date_of_birth || null,
            m.contact_details ?? null,
            m.status,
          ]
        );
      }
    }

    return family;
  });

  res.status(201).json({ family: created });
});

router.get('/:id', requirePermission('families.view'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const familyId = req.params.id;

  const famRes = await query('SELECT * FROM families WHERE id = $1 AND church_id = $2', [familyId, churchId]);
  if (famRes.rows.length === 0) {
    res.status(404).json({ error: 'Family not found' });
    return;
  }

  const membersRes = await query(
    'SELECT * FROM members WHERE family_id = $1 AND church_id = $2 ORDER BY created_at ASC',
    [familyId, churchId]
  );

  const canViewFinancials =
    req.user!.roleName === 'Super Admin' ||
    req.user!.permissions.includes('tithe.manage') ||
    req.user!.permissions.includes('reports.view');

  let financialProfile = null;
  if (canViewFinancials) {
    const titheRes = await query<{
      id: string;
      receipt_number: string;
      payment_date: string;
      total_amount: string;
      payment_method: string;
      status: string;
    }>(
      `SELECT id, receipt_number, payment_date, total_amount, payment_method, status
       FROM tithe_payments
       WHERE family_id = $1 AND church_id = $2
       ORDER BY payment_date DESC
       LIMIT 24`,
      [familyId, churchId]
    );

    const totalTithe = titheRes.rows
      .filter((t) => t.status === 'posted')
      .reduce((sum, t) => sum + Number(t.total_amount), 0);

    financialProfile = {
      totalTitheContributions: totalTithe.toFixed(2),
      recentTithePayments: titheRes.rows,
    };
  }

  res.json({
    family: famRes.rows[0],
    members: membersRes.rows,
    financialProfile,
  });
});

router.put('/:id', requirePermission('families.manage'), async (req: Request, res: Response): Promise<void> => {
  const parsed = familySchema.omit({ members: true }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const result = await query(
    `UPDATE families
     SET family_name = $1, head_name = $2, contact_number = $3, address = $4,
         house_name = $5, email = $6, status = $7, updated_at = NOW()
     WHERE id = $8 AND church_id = $9
     RETURNING *`,
    [
      d.family_name,
      d.head_name,
      d.contact_number,
      d.address ?? null,
      d.house_name ?? null,
      d.email || null,
      d.status,
      req.params.id,
      req.user!.churchId,
    ]
  );

  if (result.rows.length === 0) {
    res.status(404).json({ error: 'Family not found' });
    return;
  }

  res.json({ family: result.rows[0] });
});

router.post('/:id/members', requirePermission('families.manage'), async (req: Request, res: Response): Promise<void> => {
  const parsed = memberSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const famCheck = await query('SELECT id FROM families WHERE id = $1 AND church_id = $2', [
    req.params.id,
    req.user!.churchId,
  ]);
  if (famCheck.rows.length === 0) {
    res.status(404).json({ error: 'Family not found' });
    return;
  }

  const d = parsed.data;
  const result = await query(
    `INSERT INTO members (church_id, family_id, member_name, relationship, date_of_birth, contact_details, status)
     VALUES ($1, $2, $3, $4, $5::date, $6, $7)
     RETURNING *`,
    [
      req.user!.churchId,
      req.params.id,
      d.member_name,
      d.relationship,
      d.date_of_birth || null,
      d.contact_details ?? null,
      d.status,
    ]
  );

  res.status(201).json({ member: result.rows[0] });
});

router.put('/:id/members/:memberId', requirePermission('families.manage'), async (req: Request, res: Response): Promise<void> => {
  const parsed = memberSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const result = await query(
    `UPDATE members
     SET member_name = $1, relationship = $2, date_of_birth = $3::date,
         contact_details = $4, status = $5, updated_at = NOW()
     WHERE id = $6 AND family_id = $7 AND church_id = $8
     RETURNING *`,
    [
      d.member_name,
      d.relationship,
      d.date_of_birth || null,
      d.contact_details ?? null,
      d.status,
      req.params.memberId,
      req.params.id,
      req.user!.churchId,
    ]
  );

  if (result.rows.length === 0) {
    res.status(404).json({ error: 'Member not found' });
    return;
  }

  res.json({ member: result.rows[0] });
});

export default router;
