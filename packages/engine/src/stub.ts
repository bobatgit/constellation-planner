import type { Candidate, ProjectInputs, Override } from '@cp/schema';
import type {
  CoverageSummary,
  EngineClient,
  LinkBudgetRequest,
  LinkBudgetResult,
  SolveOptions,
  SolveProgress,
  SolveResult,
  Unsubscribe,
  VerificationReport,
} from './client';

/**
 * Deterministic placeholder engine used until Phase 3.
 *
 * It computes nothing and says so: every result carries a notice, and the
 * candidate list is empty. Returning a plausible looking design here would let
 * unchecked numbers reach the interface, which PRD section 5.1 forbids.
 */
export class StubEngineClient implements EngineClient {
  private readonly listeners = new Set<(progress: SolveProgress) => void>();

  solve(inputs: ProjectInputs, options: SolveOptions = {}): Promise<SolveResult> {
    const candidates: Candidate[] = [];
    this.emit({ stage: 'tier1', fraction: 1 });
    return Promise.resolve({
      candidates,
      recommendedId: '',
      overrides: [] as Override[],
      inputsHash: hashInputs(inputs, options),
      notice: 'Stub engine: no design is computed until Phase 3.',
    });
  }

  evaluateLayout(candidate: Candidate): Promise<CoverageSummary> {
    throw new Error(`Stub engine: coverage evaluation is not implemented (received ${candidate.id})`);
  }

  linkBudget(request: LinkBudgetRequest): Promise<LinkBudgetResult> {
    throw new Error(`Stub engine: link budget is not implemented (received ${request.downlinkMHz} MHz)`);
  }

  verify(_result: SolveResult): Promise<VerificationReport> {
    return Promise.resolve({
      status: 'pending',
      checkedAt: '1970-01-01T00:00:00Z',
      differences: [],
    });
  }

  cancel(): void {
    this.listeners.clear();
  }

  onProgress(listener: (progress: SolveProgress) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(progress: SolveProgress): void {
    for (const listener of this.listeners) {
      listener(progress);
    }
  }
}

/**
 * Hash the inputs and options without any ambient API.
 *
 * FNV-1a runs over the canonical JSON text, which keeps the stub deterministic
 * and free of crypto and time sources.
 * @param inputs project inputs
 * @param options solve options
 * @returns 8 hexadecimal characters
 */
/**
 * Serialise with sorted keys, so the hash cannot depend on property order.
 * @param value value to serialise
 * @returns a stable JSON string
 */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      return item;
    }
    return Object.fromEntries(Object.entries(item as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)));
  });
}

export function hashInputs(inputs: ProjectInputs, options: SolveOptions = {}): string {
  const text = canonical({ inputs, options });
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
