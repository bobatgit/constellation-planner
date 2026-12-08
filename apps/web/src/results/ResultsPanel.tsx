import { categoryOfInput, type LocalSolveResult } from '@cp/engine';
import { useEffect, useState } from 'react';
import { debounce } from '../engine/debounce';

/** Quiet period before a solve, PRD section 5.1. */
const SOLVE_DEBOUNCE_MS = 150;

/**
 * Quiet period before a verification.
 *
 * A full Tier 2 pass at D32 settings runs thousands of coverage steps. Starting one
 * after every solve made several of them compete with the next edit's solve, which is
 * what pushed the interactive path past its one-second budget; verifying a design the
 * user has already moved past wastes the worker.
 */
const VERIFY_DEBOUNCE_MS = 1_000;
import { createEngineClient } from '../engine/client';
import { useProject, useProjectApi } from '../state/provider';
import { EXPLANATIONS, unexplained } from './explain';
import { tradeoffRows } from './tradeoff';
import './results.css';

/**
 * Results panel, PRD sections 5.5 and 9.3.
 *
 * The badge says Estimated until Tier 2 confirms the recommendation, and Differs
 * when it does not. Nothing here recomputes anything: the panel renders what the
 * engine client returned, and the map paints the same result.
 */

/** What the panel shows, derived from one solve. */
export interface ResultSummary {
  badge: 'No design' | 'Estimated' | 'Verified' | 'Differs';
  headline: string;
  satellites: string;
  overrides: string[];
}

/**
 * Turn a solve result into the panel's text.
 * @param result the client result
 * @param verification the verdict, when Tier 2 has run
 * @returns the summary
 */
export function summarise(
  result: Pick<LocalSolveResult, 'readiness' | 'candidates' | 'recommendedId'>,
  verification: 'pending' | 'verified' | 'differs',
): ResultSummary {
  const recommended = result.candidates.find((candidate) => candidate.id === result.recommendedId);
  if (recommended === undefined) {
    return {
      badge: 'No design',
      headline: `Readiness ${result.readiness.level}: ${result.readiness.next?.message ?? 'no design yet'}`,
      satellites: '—',
      overrides: [],
    };
  }
  const badge = verification === 'verified' ? 'Verified' : verification === 'differs' ? 'Differs' : 'Estimated';
  return {
    badge,
    headline: `${recommended.orbitClass} at ${Math.round(recommended.altitudeKm)} km, ${Math.round(recommended.inclinationDeg)}°`,
    satellites: `${recommended.planes} × ${recommended.perPlane} = ${recommended.totalSatellites} satellites`,
    overrides: [],
  };
}

const engineClient = createEngineClient();

/** The figures this panel displays, named so the explanation crawl and the view cannot disagree. */
const SHOWN_FIGURES = ['orbit.altitudeKm', 'orbit.inclinationDeg', 'design.planes', 'design.perPlane', 'result.badge'];

/**
 * The results panel.
 * @returns the panel
 */
export function ResultsPanel() {
  const inputs = useProject((state) => state.project.inputs);
  const store = useProjectApi();

  /**
   * Move a ranked category to the top and solve again, PRD 5.3 and 9.4.
   * @param category the category the user prefers
   */
  const prefer = (category: Parameters<typeof engineClient.preferInput>[1]): void => {
    void engineClient.preferInput(inputs, category).then((preferred) => {
      store.getState().update((draft) => {
        draft.inputs.decision.ranking = preferred.inputs.decision.ranking;
      });
    });
  };

  /**
   * Apply an advice card's change, PRD 6.2.
   * @param change the card's change
   */
  const apply = (change: NonNullable<LocalSolveResult['advice'][number]['change']>): void => {
    store.getState().update((draft) => {
      if (change.input === 'orbit.family') {
        draft.inputs.orbit.family = change.to as typeof draft.inputs.orbit.family;
      } else if (change.input === 'comms.availabilityPct' && draft.inputs.comms !== undefined) {
        draft.inputs.comms.availabilityPct = Number(change.to);
      } else if (change.input === 'comms.throughputBasis') {
        const throughput = draft.inputs.comms?.throughput;
        if (throughput !== undefined) {
          throughput.basis = change.to as typeof throughput.basis;
        }
      }
    });
  };
  const [result, setResult] = useState<LocalSolveResult>();
  const [verdict, setVerdict] = useState<'pending' | 'verified' | 'differs'>('pending');

  useEffect(() => {
    let current = true;
    let solvedForVerify: LocalSolveResult | undefined;
    const verification = debounce(() => {
      const target = solvedForVerify;
      if (target === undefined) {
        return;
      }
      void engineClient.verify(target, inputs).then((report) => {
        if (current && engineClient.currentGeneration() === target.generation) {
          setVerdict(report.status === 'pending' ? 'pending' : report.status);
        }
      });
    }, VERIFY_DEBOUNCE_MS);
    const scheduled = debounce(() => {
      void engineClient.solve(inputs).then((solved) => {
      // A superseded solve must not paint, whichever panel asked for it.
      if (!current || engineClient.currentGeneration() !== solved.generation) {
        return;
      }
      setResult(solved);
      setVerdict('pending');
        solvedForVerify = solved;
        verification.run();
      });
    }, SOLVE_DEBOUNCE_MS);
    scheduled.run();
    return () => {
      current = false;
      scheduled.cancel();
      verification.cancel();
    };
  }, [inputs]);

  const summary = summarise(result ?? { readiness: { level: 'R0', next: undefined }, candidates: [], recommendedId: '' }, verdict);

  return (
    <section className="results" aria-labelledby="results-heading" data-testid="results-panel">
      <h2 className="panel__title" id="results-heading">
        Result
      </h2>
      <p className={`results__badge results__badge--${summary.badge.toLowerCase().replace(' ', '-')}`} data-testid="result-badge">
        {summary.badge}
      </p>
      <p className="results__headline" data-testid="result-headline">
        {summary.headline}
      </p>
      <p className="results__satellites" data-testid="result-satellites">
        {summary.satellites}
      </p>

      {/* PRD 9.4: every figure names its formula, its inputs and its reference. The panel renders the registry
          rather than a hand-written note, so a figure without an entry is visible here as a gap. */}
      {/* What the figures mean, in words, before the formulas: the walkthrough report was that the numbers arrived
          without a meaning attached. */}
      <dl className="results__meaning" data-testid="result-meaning">
        {SHOWN_FIGURES.map((path) => {
          const explanation = EXPLANATIONS[path];
          return explanation === undefined ? null : (
            <div key={path} className="results__meaning-row">
              <dt>{explanation.label}</dt>
              <dd>
                {explanation.meaning} <span className="results__meaning-wrong">{explanation.ifWrong}</span>
              </dd>
            </div>
          );
        })}
      </dl>

      <details className="results__explain" data-testid="result-explain">
        <summary>How these figures are computed</summary>
        <ul>
          {SHOWN_FIGURES.map((path) => {
            const entry = EXPLANATIONS[path];
            return (
              <li key={path} data-testid={`explain-${path}`}>
                <strong>{entry?.label ?? path}</strong>: {entry?.formula ?? 'no explanation recorded'}
                <br />
                <span className="results__explain-meta">
                  inputs: {entry?.inputs.join(', ') ?? '—'}; reference: {entry?.reference ?? '—'}
                </span>
              </li>
            );
          })}
        </ul>
        {unexplained(SHOWN_FIGURES).length === 0 ? null : (
          <p className="results__explain-gap" role="alert">
            Figures without an explanation: {unexplained(SHOWN_FIGURES).join(', ')}
          </p>
        )}
      </details>

      {result === undefined || result.candidates.length === 0 ? null : (
        <table className="results__tradeoff" data-testid="result-tradeoff">
          <caption>Designs compared</caption>
          <thead>
            <tr>
              <th scope="col">Design</th>
              <th scope="col">Planes and satellites</th>
            </tr>
          </thead>
          <tbody>
            {tradeoffRows(result).map((row) => (
              <tr key={row.id} data-selected={row.selected ? 'true' : 'false'}>
                <td>{row.selected ? row.headline + ' (chosen)' : row.headline}</td>
                <td>{row.satellites}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {result === undefined || result.warnings.length === 0 ? null : (
        <ul className="results__warnings" data-testid="result-warnings">
          {result.warnings.map((warning, index) => (
            <li key={index}>{warning}</li>
          ))}
        </ul>
      )}

      {result === undefined || result.overrides.length === 0 ? null : (
        <ul className="results__overrides" data-testid="result-overrides">
          {result.overrides.map((item) => {
            const category = categoryOfInput(item.input);
            return (
              <li key={item.ruleId}>
                <strong>{item.ruleId}</strong> {item.input}: {item.from} → {item.to}. {item.reason}
                {category === undefined ? null : (
                  <button
                    type="button"
                    className="results__prefer"
                    data-testid={'prefer-' + item.ruleId}
                    onClick={() => prefer(category)}
                  >
                    Prefer my input
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {result === undefined || result.advice.length === 0 ? null : (
        <ul className="results__advice" data-testid="result-advice">
          {result.advice.slice(0, 3).map((card) => (
            <li key={card.ruleId}>
              <strong>{card.title}</strong> {card.detail}
              {card.change === undefined ? null : (
                <button
                  type="button"
                  className="results__apply"
                  data-testid={'apply-' + card.ruleId}
                  onClick={() => apply(card.change!)}
                >
                  Apply
                </button>
              )}
              {card.deltaSatellites === undefined ? null : (
                <span className="results__delta" data-testid={'advice-delta-' + card.ruleId}>
                  {' '}
                  Δ {card.deltaSatellites >= 0 ? '+' : ''}
                  {card.deltaSatellites} satellites (estimated)
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
