/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Request, Response, NextFunction } from 'express';
import type { UserRole } from '../types/index.ts';
import { CURRENT_USER_SESSIONS } from '../mock/seedData.ts';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    name: string;
    role: UserRole;
    tenantId: string;
  };
}

export function authenticateToken(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  // In dev / preview environment, extract role from Authorization header or X-Role header
  const authHeader = req.headers['authorization'];
  const roleHeader = (req.headers['x-role'] as UserRole) || 'TPS_MANAGER';

  const userSession = CURRENT_USER_SESSIONS[roleHeader] || CURRENT_USER_SESSIONS.TPS_MANAGER;

  req.user = {
    id: userSession.id,
    name: userSession.name,
    role: userSession.role,
    tenantId: 'tenant_001',
  };

  next();
}

export function authorizeRoles(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized: Autentikasi diperlukan.' });
      return;
    }

    // SUPER_ADMIN has god-mode across all modules
    if (req.user.role === 'SUPER_ADMIN') {
      next();
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Forbidden: Peran ${req.user.role} tidak memiliki izin mengakses endpoint ini.`,
        requiredRoles: allowedRoles,
      });
      return;
    }

    next();
  };
}
