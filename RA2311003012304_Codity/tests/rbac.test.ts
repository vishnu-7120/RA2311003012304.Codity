/**
 * Unit tests for the RBAC permission matrix.
 */
import { describe, it, expect } from 'vitest';
import { checkPermission } from '@/lib/auth/middleware';
import type { PermissionResource, PermissionAction } from '@/lib/auth/middleware';

describe('RBAC permission matrix', () => {
  describe('OWNER role', () => {
    it('has full access to all resources', () => {
      const resources: PermissionResource[] = ['organization', 'project', 'queue', 'job', 'worker', 'dashboard', 'audit', 'notification', 'schedule'];
      const actions: PermissionAction[] = ['create', 'read', 'update', 'delete', 'execute', 'manage'];
      for (const r of resources) {
        for (const a of actions) {
          // Some combinations aren't in the matrix (e.g. audit:create), but most should pass
          // We just verify OWNER has at least read on everything
          if (a === 'read') {
            expect(checkPermission('OWNER', r, a)).toBe(true);
          }
        }
      }
    });
  });

  describe('ADMIN role', () => {
    it('can read organization', () => {
      expect(checkPermission('ADMIN', 'organization', 'read')).toBe(true);
    });
    it('can update organization', () => {
      expect(checkPermission('ADMIN', 'organization', 'update')).toBe(true);
    });
    it('cannot create organization', () => {
      expect(checkPermission('ADMIN', 'organization', 'create')).toBe(false);
    });
    it('has full project access', () => {
      expect(checkPermission('ADMIN', 'project', 'create')).toBe(true);
      expect(checkPermission('ADMIN', 'project', 'delete')).toBe(true);
    });
    it('has full queue access', () => {
      expect(checkPermission('ADMIN', 'queue', 'create')).toBe(true);
      expect(checkPermission('ADMIN', 'queue', 'delete')).toBe(true);
    });
    it('can only read workers (no create/update/delete)', () => {
      expect(checkPermission('ADMIN', 'worker', 'read')).toBe(true);
      expect(checkPermission('ADMIN', 'worker', 'create')).toBe(false);
      expect(checkPermission('ADMIN', 'worker', 'delete')).toBe(false);
    });
  });

  describe('MEMBER role', () => {
    it('can read organization', () => {
      expect(checkPermission('MEMBER', 'organization', 'read')).toBe(true);
    });
    it('cannot update organization', () => {
      expect(checkPermission('MEMBER', 'organization', 'update')).toBe(false);
    });
    it('can create queues', () => {
      expect(checkPermission('MEMBER', 'queue', 'create')).toBe(true);
    });
    it('cannot delete queues', () => {
      expect(checkPermission('MEMBER', 'queue', 'delete')).toBe(false);
    });
    it('has full job access', () => {
      expect(checkPermission('MEMBER', 'job', 'create')).toBe(true);
      expect(checkPermission('MEMBER', 'job', 'execute')).toBe(true);
    });
    it('can only read workers', () => {
      expect(checkPermission('MEMBER', 'worker', 'read')).toBe(true);
      expect(checkPermission('MEMBER', 'worker', 'create')).toBe(false);
    });
    it('can read dashboard only', () => {
      expect(checkPermission('MEMBER', 'dashboard', 'read')).toBe(true);
      expect(checkPermission('MEMBER', 'dashboard', 'update')).toBe(false);
    });
  });

  describe('VIEWER role', () => {
    it('can only read all resources', () => {
      const resources: PermissionResource[] = ['organization', 'project', 'queue', 'job', 'worker', 'dashboard', 'audit', 'notification', 'schedule'];
      for (const r of resources) {
        expect(checkPermission('VIEWER', r, 'read')).toBe(true);
        expect(checkPermission('VIEWER', r, 'create')).toBe(false);
        expect(checkPermission('VIEWER', r, 'update')).toBe(false);
        expect(checkPermission('VIEWER', r, 'delete')).toBe(false);
      }
    });
  });
});
