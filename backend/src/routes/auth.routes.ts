import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db/index.js';
import { authenticate, signToken } from '../middleware/auth.js';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

router.post('/login', async (req: Request, res: Response): Promise<void> => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid email or password format' });
    return;
  }

  const { email, password } = parsed.data;
  const userRes = await query<{
    id: string;
    church_id: string;
    role_id: string;
    role_name: string;
    email: string;
    password_hash: string;
    full_name: string;
    is_active: boolean;
  }>(
    `SELECT u.id, u.church_id, u.role_id, r.name AS role_name, u.email, u.password_hash, u.full_name, u.is_active
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE LOWER(u.email) = LOWER($1)
     LIMIT 1`,
    [email]
  );

  if (userRes.rows.length === 0) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const user = userRes.rows[0];
  if (!user.is_active) {
    res.status(403).json({ error: 'Account is deactivated' });
    return;
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  await query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [user.id]);

  const permRes = await query<{ code: string }>(
    `SELECT p.code FROM role_permissions rp
     JOIN permissions p ON p.id = rp.permission_id
     WHERE rp.role_id = $1`,
    [user.role_id]
  );

  const token = signToken({ userId: user.id, churchId: user.church_id });
  res.json({
    token,
    user: {
      id: user.id,
      churchId: user.church_id,
      email: user.email,
      fullName: user.full_name,
      role: user.role_name,
      permissions: permRes.rows.map((r) => r.code),
    },
  });
});

router.get('/me', authenticate, async (req: Request, res: Response): Promise<void> => {
  res.json({ user: req.user });
});

export default router;
