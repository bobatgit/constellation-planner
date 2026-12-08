import { useState } from 'react';
import { feedbackUrl } from './feedback';
import './help.css';

/**
 * Help and feedback, PRD sections 9.4 and 12, work package W9.5.
 *
 * The panel answers the questions a new user asks first, in the order they ask them, and offers a feedback link that
 * carries the version and the browser. It opens the user's own browser at a new issue: nothing leaves the app by
 * itself.
 */

/** The repository a report goes to. */
const REPOSITORY = 'bobatgit/constellation-planner';

/** The version the build reports. */
const VERSION = '1.0.0';

/** The topics, in the order a new user meets them. */
const TOPICS: ReadonlyArray<{ id: string; question: string; answer: string }> = [
  {
    id: 'start',
    question: 'Why does it say "No design"?',
    answer:
      'A design needs a target and a coverage rule. Add a target from the map, the region picker, an import or a pasted link, then choose continuous or windows coverage. The readiness meter names the next input that would move the design furthest.',
  },
  {
    id: 'badge',
    question: 'What does the badge mean?',
    answer:
      'Estimated means Tier 1 sized the design and the background check has not finished. Verified means Tier 2 measured it independently and agreed within one plane or 15 percent. Differs means Tier 2 measured something else; the figure behind the verdict is shown.',
  },
  {
    id: 'numbers',
    question: 'Where does a number come from?',
    answer:
      'Open "How these figures are computed" under the result. Every figure names its formula, the inputs it depends on and the specification reference behind it.',
  },
  {
    id: 'override',
    question: 'It changed one of my inputs. Why?',
    answer:
      'A conflict rule resolved a contradiction by changing the lowest-ranked input. The overrides list says which rule and why. Use "Prefer my input" to move that input up the ranking and solve again.',
  },
  {
    id: 'globe',
    question: 'The globe will not open',
    answer:
      'The globe needs WebGL2. Without it the app says so and the 2D map keeps working. The scrubber under the map still moves the instant both views read.',
  },
  {
    id: 'assistant',
    question: 'Do I need the assistant?',
    answer:
      'No. It is off until you add your own provider key, and every core flow works without it. It shows what would be sent before anything leaves the browser.',
  },
  {
    id: 'export',
    question: 'What can I take away?',
    answer:
      'Prepare exports builds a CSV bundle, a TLE per satellite, an OEM in KVN and XML, a static and an animated KMZ, and a report. A file that was simplified to fit an import limit says so beside its name.',
  },
];

/**
 * The help panel.
 * @returns the panel
 */
export function HelpPanel() {
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState('');

  return (
    <div className="help">
      <button
        type="button"
        className="help__toggle"
        aria-expanded={open}
        data-testid="help-toggle"
        onClick={() => setOpen((value) => !value)}
      >
        Help
      </button>

      {open ? (
        <section className="help__panel" aria-label="Help" data-testid="help-panel">
          <dl className="help__topics">
            {TOPICS.map((topic) => (
              <div key={topic.id} className="help__topic" data-testid={`help-${topic.id}`}>
                <dt>{topic.question}</dt>
                <dd>{topic.answer}</dd>
              </div>
            ))}
          </dl>

          <div className="help__feedback">
            <label className="help__label" htmlFor="help-problem">
              Something wrong, or an idea?
            </label>
            <textarea
              id="help-problem"
              className="help__problem"
              rows={3}
              value={problem}
              onChange={(event) => setProblem(event.target.value)}
              data-testid="help-problem"
            />
            <a
              className="help__link"
              href={feedbackUrl({
                repository: REPOSITORY,
                version: VERSION,
                browser: navigator.userAgent,
                ...(problem.trim() === '' ? {} : { problem }),
              })}
              target="_blank"
              rel="noreferrer"
              data-testid="feedback-link"
            >
              Open a pre-filled issue
            </a>
            <p className="help__note">Nothing is sent from here. The link opens your browser at a new issue.</p>
          </div>
        </section>
      ) : null}
    </div>
  );
}
