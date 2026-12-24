'use client';

import { IconExternal, IconRefresh } from '@/components/shared/Icons';
import { useI18n } from '@/lib/i18n';
import type { SongDetailState } from './useSongDetail';

/** The song's recordings in ChurchTools (e.g. YouTube), where the transcript comes from. */
export function RecordingLinks({ songDetail, online }: { songDetail: SongDetailState; online: boolean }) {
  const { t } = useI18n();
  const { detail, linksBusy, linksError } = songDetail;
  return (
    <>
      <div className="field">
        <span>{t('gen_recording')}</span>
        {!detail?.links.length && <p className="hint">{t('gen_noLink')}</p>}
      </div>
      <div className="editor-actions" style={{ paddingTop: 0 }}>
        {detail?.links.map((l) => (
          <a key={l.url} className="btn small" href={l.url} target="_blank" rel="noreferrer noopener" title={l.url}>
            <IconExternal size={18} />
            {l.title || t('gen_openVideo')}
          </a>
        ))}
        <button
          className="btn small"
          onClick={() => void songDetail.reloadLinks()}
          disabled={linksBusy || !online || !detail}
        >
          <IconRefresh size={18} />
          {linksBusy ? t('busy') : t('refresh')}
        </button>
      </div>
      {linksError && <p className="hint">{linksError}</p>}
    </>
  );
}
