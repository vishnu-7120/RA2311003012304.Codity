/**
 * Job state machine (per spec).
 */
import { StateTransitionError } from '@/lib/errors';
import type { JobStatus } from '@/types/flowforge';

const TRANSITIONS: Record<JobStatus, JobStatus[]> = {
  DRAFT: ['QUEUED', 'SCHEDULED', 'CANCELLED'],
  QUEUED: ['CLAIMED', 'CANCELLED'],
  SCHEDULED: ['QUEUED', 'CANCELLED'],
  CLAIMED: ['RUNNING', 'QUEUED', 'FAILED'],
  RUNNING: ['COMPLETED', 'FAILED'],
  COMPLETED: [],
  FAILED: ['QUEUED'],
  CANCELLED: [],
};

export function canTransition(from: JobStatus, to: JobStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertTransition(from: JobStatus, to: JobStatus): void {
  if (!canTransition(from, to)) {
    throw new StateTransitionError(from, to);
  }
}

export function getValidTransitions(from: JobStatus): JobStatus[] {
  return TRANSITIONS[from] || [];
}
