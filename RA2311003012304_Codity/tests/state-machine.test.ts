/**
 * Unit tests for the job state machine.
 * Verifies all valid transitions and rejection of invalid ones.
 */
import { describe, it, expect } from 'vitest';
import { canTransition, assertTransition, getValidTransitions } from '@/lib/job/state-machine';
import { StateTransitionError } from '@/lib/errors';
import type { JobStatus } from '@/types/flowforge';

describe('job state machine', () => {
  describe('canTransition', () => {
    it('allows DRAFT -> QUEUED', () => {
      expect(canTransition('DRAFT', 'QUEUED')).toBe(true);
    });

    it('allows DRAFT -> SCHEDULED', () => {
      expect(canTransition('DRAFT', 'SCHEDULED')).toBe(true);
    });

    it('allows QUEUED -> CLAIMED', () => {
      expect(canTransition('QUEUED', 'CLAIMED')).toBe(true);
    });

    it('allows QUEUED -> CANCELLED', () => {
      expect(canTransition('QUEUED', 'CANCELLED')).toBe(true);
    });

    it('allows SCHEDULED -> QUEUED (trigger fires)', () => {
      expect(canTransition('SCHEDULED', 'QUEUED')).toBe(true);
    });

    it('allows CLAIMED -> RUNNING', () => {
      expect(canTransition('CLAIMED', 'RUNNING')).toBe(true);
    });

    it('allows CLAIMED -> QUEUED (claim timeout)', () => {
      expect(canTransition('CLAIMED', 'QUEUED')).toBe(true);
    });

    it('allows RUNNING -> COMPLETED', () => {
      expect(canTransition('RUNNING', 'COMPLETED')).toBe(true);
    });

    it('allows RUNNING -> FAILED', () => {
      expect(canTransition('RUNNING', 'FAILED')).toBe(true);
    });

    it('allows FAILED -> QUEUED (retry)', () => {
      expect(canTransition('FAILED', 'QUEUED')).toBe(true);
    });

    it('disallows DRAFT -> RUNNING (skip states)', () => {
      expect(canTransition('DRAFT', 'RUNNING')).toBe(false);
    });

    it('disallows COMPLETED -> any (terminal)', () => {
      const statuses: JobStatus[] = ['DRAFT', 'QUEUED', 'SCHEDULED', 'CLAIMED', 'RUNNING', 'FAILED', 'CANCELLED'];
      for (const s of statuses) {
        expect(canTransition('COMPLETED', s)).toBe(false);
      }
    });

    it('disallows CANCELLED -> any (terminal)', () => {
      const statuses: JobStatus[] = ['DRAFT', 'QUEUED', 'SCHEDULED', 'CLAIMED', 'RUNNING', 'COMPLETED', 'FAILED'];
      for (const s of statuses) {
        expect(canTransition('CANCELLED', s)).toBe(false);
      }
    });
  });

  describe('assertTransition', () => {
    it('does not throw on valid transition', () => {
      expect(() => assertTransition('QUEUED', 'CLAIMED')).not.toThrow();
    });

    it('throws StateTransitionError on invalid transition', () => {
      expect(() => assertTransition('COMPLETED', 'RUNNING')).toThrow(StateTransitionError);
    });

    it('error message contains from and to states', () => {
      try {
        assertTransition('COMPLETED', 'RUNNING');
        expect.fail('Should have thrown');
      } catch (e) {
        expect(e).toBeInstanceOf(StateTransitionError);
        const err = e as StateTransitionError;
        expect(err.message).toContain('COMPLETED');
        expect(err.message).toContain('RUNNING');
      }
    });
  });

  describe('getValidTransitions', () => {
    it('returns valid next states for DRAFT', () => {
      const next = getValidTransitions('DRAFT');
      expect(next).toContain('QUEUED');
      expect(next).toContain('SCHEDULED');
      expect(next).toContain('CANCELLED');
    });

    it('returns empty array for terminal states', () => {
      expect(getValidTransitions('COMPLETED')).toEqual([]);
      expect(getValidTransitions('CANCELLED')).toEqual([]);
    });
  });
});
