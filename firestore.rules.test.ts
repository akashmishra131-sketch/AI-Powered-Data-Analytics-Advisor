/**
 * Security Rule Verification Specification (Dirty Dozen Adversarial Suite)
 * Validates DRAFT_firestore.rules / firestore.rules invariants.
 */

export interface SecurityTestCase {
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    name: '01. Unauthenticated read on saved analysis',
    operation: 'get',
    path: '/users/userA/analyses/analysis_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '02. Cross-tenant get on another user analysis',
    operation: 'get',
    path: '/users/userA/analyses/analysis_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '03. Cross-tenant list scraping on another user analyses',
    operation: 'list',
    path: '/users/userA/analyses',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '04. Unverified email account attempting user profile creation',
    operation: 'create',
    path: '/users/userA',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '05. Shadow field injection (role: admin) on user profile creation',
    operation: 'create',
    path: '/users/userA',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '06. ID poisoning with disallowed characters in analysisId',
    operation: 'create',
    path: '/users/userA/analyses/bad$id..slash',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '07. Orphaned analysis creation without parent /users/{userId} document',
    operation: 'create',
    path: '/users/userA/analyses/analysis_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '08. OwnerId spoofing on analysis creation',
    operation: 'create',
    path: '/users/userA/analyses/analysis_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '09. Client-forged timestamp on analysis creation',
    operation: 'create',
    path: '/users/userA/analyses/analysis_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Tampering with immutable ownerId/createdAt/fileName during update',
    operation: 'update',
    path: '/users/userA/analyses/analysis_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Oversized title (>160 chars) on analysis write',
    operation: 'create',
    path: '/users/userA/analyses/analysis_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Type poisoning (non-string title) on analysis update',
    operation: 'update',
    path: '/users/userA/analyses/analysis_1',
    expected: 'PERMISSION_DENIED',
  },
];
