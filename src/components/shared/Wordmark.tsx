'use client';

export function Wordmark() {
  return (
    <div className="wordmark" aria-label="ClickTrack">
      {['C', 'T'].map((c, i) => (
        <span key={c} className={`plate${i === 0 ? ' on' : ''}`}>
          {c}
        </span>
      ))}
      <span style={{ font: '700 30px/1 var(--font-plate)', marginLeft: 6 }}>ClickTrack</span>
    </div>
  );
}
