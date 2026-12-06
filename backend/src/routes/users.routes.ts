import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db/index.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission('users.manage'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const [usersRes, rolesRes] = await Promise.all([
    query(
      `SELECT u.id, u.email, u.full_name, u.phone, u.is_active, u.last_login_at, r.name AS role_name, r.id AS role_id
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.church_id = $1
       ORDER BY u.created_at ASC`,
      [churchId]
    ),
    query('SELECT id, name, description FROM roles WHERE church_id = $1 ORDER BY name', [churchId]),
  ]);
  res.json({ users: usersRes.rows, roles: rolesRes.rows });
});

const createUserSchema = z.object({
  email: z.string().email(),
  full_name: z.string().min(2),
  password: z.string().min(6),
  role_id: z.string().uuid(),
  phone: z.string().optional().nullable(),
});

router.post('/', requirePermission('users.manage'), async (req: Request, res: Response): Promise<void> => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const hash = await bcrypt.hash(d.password, 10);
  const result = await query(
    `INSERT INTO users (church_id, role_id, email, password_hash, full_name, phone)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, email, full_name, phone, is_active`,
    [req.user!.churchId, d.role_id, d.email, hash, d.full_name, d.phone ?? null]
  );

  res.status(201).json({ user: result.rows[0] });
});

export default router;
