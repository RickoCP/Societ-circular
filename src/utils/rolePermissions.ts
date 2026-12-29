/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { UserRole } from '../types';

export interface MobileNavItemConfig {
  id: string;
  label: string;
  iconName: 'home' | 'smartphone' | 'coins' | 'factory' | 'truck' | 'finance' | 'shield' | 'award' | 'dashboard';
}

export const ROLE_ALLOWED_MENUS: Record<UserRole, string[]> = {
  SUPER_ADMIN: [
    'command-center',
    'collector',
    'citizen',
    'bank-sampah',
    'tps-ops',
    'fleet',
    'finance',
    'complaints',
    'carbon',
    'analytics',
    'audit',
    'docs',
  ],
  TPS_MANAGER: [
    'command-center',
    'collector',
    'citizen',
    'bank-sampah',
    'tps-ops',
    'fleet',
    'finance',
    'complaints',
    'carbon',
    'analytics',
    'audit',
    'docs',
  ],
  VILLAGE_ADMIN: [
    'command-center',
    'citizen',
    'bank-sampah',
    'finance',
    'complaints',
    'carbon',
    'analytics',
    'audit',
    'docs',
  ],
  FIELD_COORDINATOR: [
    'command-center',
    'collector',
    'fleet',
    'complaints',
    'analytics',
    'docs',
  ],
  COLLECTOR: [
    'collector',
    'fleet',
    'complaints',
    'docs',
  ],
  TPS_OPERATOR: [
    'tps-ops',
    'fleet',
    'command-center',
    'carbon',
    'docs',
  ],
  WASTE_BANK_OPERATOR: [
    'bank-sampah',
    'citizen',
    'analytics',
    'docs',
  ],
  TREASURER: [
    'finance',
    'bank-sampah',
    'carbon',
    'analytics',
    'audit',
    'docs',
  ],
  CITIZEN: [
    'citizen',
    'bank-sampah',
    'complaints',
    'analytics',
    'docs',
  ],
  BUSINESS_PARTNER: [
    'citizen',
    'finance',
    'complaints',
    'docs',
  ],
};

export function isRoleAllowedMenu(role: UserRole, menuId: string): boolean {
  const allowed = ROLE_ALLOWED_MENUS[role];
  if (!allowed) return false;
  return allowed.includes(menuId);
}

export function getDefaultTabForRole(role: UserRole): string {
  switch (role) {
    case 'COLLECTOR':
      return 'collector';
    case 'CITIZEN':
    case 'BUSINESS_PARTNER':
      return 'citizen';
    case 'TPS_OPERATOR':
      return 'tps-ops';
    case 'WASTE_BANK_OPERATOR':
      return 'bank-sampah';
    case 'TREASURER':
      return 'finance';
    case 'FIELD_COORDINATOR':
    case 'TPS_MANAGER':
    case 'VILLAGE_ADMIN':
    case 'SUPER_ADMIN':
    default:
      return 'command-center';
  }
}
