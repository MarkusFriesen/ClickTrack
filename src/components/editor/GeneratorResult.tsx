'use client';

import type { GenerateResult } from '@/lib/generate/types';
import { type MessageKey, useI18n } from '@/lib/i18n';
import { formatDuration } from '@/lib/track';

/** What the generator found: how many sections, how many of them measured, warnings, and the lines it matched. */
export function GeneratorResult({ result }: { result: GenerateResult }) {
  const { t, plural } = useI18n();
  const { sections, warnings, matched } = result;
  return (
    <div className="gen-result" role="status">
      <p>
        {t('gen_done', {
          count: sections.length,
          measured: sections.filter((s) => s.confidence === 'measured').length,
        })}
      </p>
      {warnings.map((w) => (
        <p key={w} className="hint">
          {t(`warn_${w}` as MessageKey)}
        </p>
      ))}
      {matched.length > 0 && (
        <details>
          <summary>{plural('gen_matched', matched.length)}</summary>
          <ul>
            {matched.map((m, i) => (
              <li key={i}>
                <span className="num">{formatDuration(m.cue.time)}</span> {m.label}: “{m.cue.text}”
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
