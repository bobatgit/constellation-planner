/**
 * Font specimen page, gate P1-14. It renders one string per script from local
 * webfonts only, so the gate does not depend on map data or the network.
 */

interface SpecimenRow {
  script: string;
  text: string;
  family: string;
}

const ROWS: SpecimenRow[] = [
  { script: 'latin', text: 'Constellation Planner', family: 'Noto Sans' },
  { script: 'cyrillic', text: 'Спутниковая группировка', family: 'Noto Sans' },
  { script: 'greek', text: 'Δορυφορικός αστερισμός', family: 'Noto Sans' },
  { script: 'arabic', text: 'كوكبة الأقمار الصناعية', family: 'Noto Sans Arabic' },
  { script: 'hebrew', text: 'קבוצת כוכבים מלאכותיים', family: 'Noto Sans Hebrew' },
  { script: 'devanagari', text: 'उपग्रह नक्षत्र', family: 'Noto Sans Devanagari' },
  { script: 'thai', text: 'กลุ่มดาวเทียม', family: 'Noto Sans Thai' },
  { script: 'han', text: '卫星星座规划', family: 'Noto Sans SC' },
];

/**
 * Render every script from a local font file.
 * @returns the specimen page
 */
export function Specimen() {
  return (
    <main className="specimen" aria-label="Font specimen" data-testid="specimen">
      <link rel="stylesheet" href="/fonts/specimen.css" />
      <h1 className="specimen__title">Script coverage</h1>
      <p className="specimen__hint">
        Each line uses a local font file. Gate P1-14 fails if a glyph falls back or a face is missing.
      </p>
      <ul className="specimen__list">
        {ROWS.map((row) => (
          <li key={row.script} className="specimen__row" data-testid={`specimen-${row.script}`}>
            <span className="specimen__name">{row.script}</span>
            <span className="specimen__text" style={{ fontFamily: `"${row.family}"` }} data-script={row.script}>
              {row.text}
            </span>
          </li>
        ))}
      </ul>
      <p className="specimen__back">
        <a href="/">Back to the app</a>
      </p>
    </main>
  );
}
