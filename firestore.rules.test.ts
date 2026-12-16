/**
 * Firestore Security Rules Test Suite — Penyetan 234
 * Verifies all Dirty Dozen adversarial payloads return PERMISSION_DENIED
 * and valid owner/admin workflows succeed under @firebase/rules-unit-testing.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actorUid: string | null;
  actorEmailVerified: boolean;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated create month',
    operation: 'create',
    path: '/users/user1/months/2026-01',
    actorUid: null,
    actorEmailVerified: false,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified admin email spoof',
    operation: 'get',
    path: '/users/user1',
    actorUid: 'attacker',
    actorEmailVerified: false,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Non-allowlisted user self-registration profile write',
    operation: 'create',
    path: '/users/stranger',
    actorUid: 'stranger',
    actorEmailVerified: true,
    payload: {
      uid: 'stranger',
      email: 'stranger@example.com',
      displayName: 'Stranger',
      role: 'user',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 31,
    name: 'Non-admin attempts to add self to allowed_accounts',
    operation: 'create',
    path: '/allowed_accounts/stranger_example_com',
    actorUid: 'stranger',
    actorEmailVerified: true,
    payload: {
      email: 'stranger@example.com',
      label: 'Stranger',
      role: 'user',
      active: true,
      addedBy: 'stranger',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 32,
    name: 'Self-assigned admin role on signup',
    operation: 'create',
    path: '/users/attacker',
    actorUid: 'attacker',
    actorEmailVerified: true,
    payload: {
      uid: 'attacker',
      email: 'attacker@example.com',
      displayName: 'Attacker',
      role: 'admin',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow ghost field on config create',
    operation: 'create',
    path: '/users/user1/configs/daftar_harga',
    actorUid: 'user1',
    actorEmailVerified: true,
    payload: {
      ownerId: 'user1',
      configType: 'daftar_harga',
      data: { items: [] },
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Cross-tenant write to another user workspace',
    operation: 'create',
    path: '/users/user1/months/2026-01',
    actorUid: 'user2',
    actorEmailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Orphan month write without parent user document',
    operation: 'create',
    path: '/users/missingUser/months/2026-01',
    actorUid: 'missingUser',
    actorEmailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'PII profile read by non-owner non-admin',
    operation: 'get',
    path: '/users/user1',
    actorUid: 'user2',
    actorEmailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Cross-user subcollection list query',
    operation: 'list',
    path: '/users/user1/months',
    actorUid: 'user2',
    actorEmailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Document ID poisoning with invalid characters',
    operation: 'create',
    path: '/users/user1/months/bad$id!',
    actorUid: 'user1',
    actorEmailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Client-forged createdAt timestamp',
    operation: 'create',
    path: '/users/user1/months/2026-02',
    actorUid: 'user1',
    actorEmailVerified: true,
    payload: {
      ownerId: 'user1',
      monthKey: '2026-02',
      sheets: [],
      monthlyStock: {},
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Immutable ownerId mutation on update',
    operation: 'update',
    path: '/users/user1/months/2026-01',
    actorUid: 'user1',
    actorEmailVerified: true,
    payload: {
      ownerId: 'user2',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unbounded sheets array exceeding 35 items',
    operation: 'update',
    path: '/users/user1/months/2026-01',
    actorUid: 'user1',
    actorEmailVerified: true,
    payload: {
      sheets: new Array(40).fill({ dateISO: '2026-01-01', items: [] }),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Admin role denied reading exclusive pimpinan_payroll collection',
    operation: 'get',
    path: '/pimpinan_payroll/2026-11',
    actorUid: 'adminUser',
    actorEmailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 14,
    name: 'Operator role denied listing exclusive pimpinan_payroll collection',
    operation: 'list',
    path: '/pimpinan_payroll',
    actorUid: 'user1',
    actorEmailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 15,
    name: 'User cannot self-assign pimpinan role on profile create without allowlist match',
    operation: 'create',
    path: '/users/attacker2',
    actorUid: 'attacker2',
    actorEmailVerified: true,
    payload: {
      uid: 'attacker2',
      email: 'attacker2@example.com',
      displayName: 'Attacker 2',
      role: 'pimpinan',
    },
    expected: 'PERMISSION_DENIED',
  },
];
