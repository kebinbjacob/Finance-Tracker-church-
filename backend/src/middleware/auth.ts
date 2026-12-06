import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { query } from '../db/index.js';

export interface AuthUser {
  userId: string;
  churchId: string;
  roleId: string;
  roleName: string;
  email: string;
  fullName: string;
  permissions: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';

export function signToken(payload: { userId: string; churchId: string }): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '12h' });
}

export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { userId: string; churchId: string };
    const userRes = await query<{
      id: string;
      church_id: string;
      role_id: string;
      role_name: string;
      email: string;
      full_name: string;
      is_active: boolean;
    }>(
      `SELECT u.id, u.church_id, u.role_id, r.name AS role_name, u.email, u.full_name, u.is_active
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = $1 AND u.church_id = $2`,
      [decoded.userId, decoded.churchId]
    );

    if (userRes.rows.length === 0 || !userRes.rows[0].is_active) {
      res.status(401).json({ error: 'Invalid or inactive user' });
      return;
    }

    const user = userRes.rows[0];
    const permRes = await query<{ code: string }>(
      `SELECT p.code
       FROM role_permissions rp
       JOIN permissions p ON p.id = rp.permission_id
       WHERE rp.role_id = $1`,
      [user.role_id]
    );

    req.user = {
      userId: user.id,
      churchId: user.church_id,
      roleId: user.role_id,
      roleName: user.role_name,
      email: user.email,
      fullName: user.full_name,
      permissions: permRes.rows.map((r) => r.code),
    };

    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requirePermission(permission: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (req.user.roleName === 'Super Admin' || req.user.permissions.includes(permission)) {
      next();
      return;
    }
    res.status(403).json({ error: `Missing required permission: ${permission}` });
  };
}
