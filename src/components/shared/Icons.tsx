// One icon family: 24px grid, 2px round strokes for UI icons, solid glyphs for the transport.
// One file on purpose: each icon is a single line of drawing, and they are read as a set.

import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

const stroke = ({ size = 24, ...p }: P) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...p,
});

const solid = ({ size = 24, ...p }: P) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'currentColor',
  'aria-hidden': true,
  ...p,
});

export const IconMenu = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);

export const IconClose = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

export const IconBack = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M15 5l-7 7 7 7" />
  </svg>
);

export const IconPlus = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IconMinus = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M5 12h14" />
  </svg>
);

export const IconUp = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M6 15l6-6 6 6" />
  </svg>
);

export const IconDown = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M6 9l6 6 6-6" />
  </svg>
);

export const IconTrash = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" />
  </svg>
);

export const IconEdit = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4" />
  </svg>
);

export const IconExternal = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5" />
  </svg>
);

export const IconPaste = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M9 5H6v15h12V5h-3M9 3.5h6v3H9zM9 12h6M9 16h4" />
  </svg>
);

export const IconRefresh = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6" />
  </svg>
);

export const IconFilter = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M4 5h16l-6 7.5V19l-4 1.5v-8L4 5z" />
  </svg>
);

export const IconList = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1" />
  </svg>
);

export const IconSignOut = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" />
  </svg>
);

export const IconVoice = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" />
  </svg>
);

export const IconMetronome = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M9 3h6l4 18H5L9 3zM12 15l5-9M7.5 15h9" />
  </svg>
);

export const IconCheck = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M5 12.5l4.5 4.5L19 7" />
  </svg>
);

export const IconCloudOff = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M3 3l18 18M8 8a5 5 0 0 0-1 9.9h10.5M12.5 6.1A5.5 5.5 0 0 1 18 11h.5a3.5 3.5 0 0 1 2.4 6" />
  </svg>
);

export const IconDownload = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
  </svg>
);

export const IconUpload = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M12 15V4M7 9l5-5 5 5M5 20h14" />
  </svg>
);

export const IconShare = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M12 15V3M8 7l4-4 4 4M8 10H6v10h12V10h-2" />
  </svg>
);

/** iOS "Add to Home Screen": a plus in a rounded square. */
export const IconAddHome = (p: P) => (
  <svg {...stroke(p)}>
    <rect x="4" y="4" width="16" height="16" rx="4" />
    <path d="M12 8v8M8 12h8" />
  </svg>
);

export const IconCompass = (p: P) => (
  <svg {...stroke(p)}>
    <circle cx="12" cy="12" r="9" />
    <path d="m15.5 8.5-2 5-5 2 2-5z" />
  </svg>
);

export const IconWand = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M4 20 15 9M14 4v3M19 9h-3M18 5l-2 2" />
  </svg>
);

/** A gradual tempo change: level, then the ramp in the last bars (up = faster, down = slower). */
export const IconRampUp = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M2 17h9l11-10" />
  </svg>
);

export const IconRampDown = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M2 7h9l11 10" />
  </svg>
);

/** The small ramp mark in a tempo plate's corner (12 x 9). */
export const RampMark = ({ faster }: { faster: boolean }) => (
  <svg
    className="rm"
    width={12}
    height={9}
    viewBox="0 0 24 18"
    fill="none"
    stroke="currentColor"
    strokeWidth={3.2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d={faster ? 'M2 16h8l12-13' : 'M2 3h8l12 13'} />
  </svg>
);

export const IconEighth = (p: P) => (
  <svg {...solid(p)}>
    <ellipse cx="8.5" cy="17.5" rx="3.6" ry="2.8" transform="rotate(-20 8.5 17.5)" />
    <path d="M11 4h1.8v13.5H11z" />
    <path d="M12.8 4c.6 2.6 2.8 3.6 4.4 5.1 1.3 1.3 1.6 3.2.9 5.1l-.9-.4c.4-1.3.1-2.5-.8-3.3-1.1-1-2.6-1.6-3.6-2.6z" />
  </svg>
);

export const IconInfinity = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M12 12c-2-2.7-3.7-4-5.5-4a4 4 0 1 0 0 8c1.8 0 3.5-1.3 5.5-4zm0 0c2 2.7 3.7 4 5.5 4a4 4 0 1 0 0-8c-1.8 0-3.5 1.3-5.5 4z" />
  </svg>
);

export const IconPlay = (p: P) => (
  <svg {...solid(p)}>
    <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.4-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" />
  </svg>
);

export const IconStop = (p: P) => (
  <svg {...solid(p)}>
    <rect x="5" y="5" width="14" height="14" rx="2" />
  </svg>
);

export const IconPrev = (p: P) => (
  <svg {...solid(p)}>
    <path d="M5 5h2.5v14H5zM20 5.9v12.2a.9.9 0 0 1-1.4.75L9.6 12.75a.9.9 0 0 1 0-1.5l9-6.1A.9.9 0 0 1 20 5.9z" />
  </svg>
);

export const IconNext = (p: P) => (
  <svg {...solid(p)}>
    <path d="M16.5 5H19v14h-2.5zM4 5.9v12.2a.9.9 0 0 0 1.4.75l9-6.1a.9.9 0 0 0 0-1.5l-9-6.1A.9.9 0 0 0 4 5.9z" />
  </svg>
);

// the beamer: a projection screen on its stand
export const IconBeamer = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M3 4h18M5 4v11h14V4M12 15v5M8 20h8" />
  </svg>
);

// recorder
export const IconRecord = (p: P) => (
  <svg {...stroke(p)}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none" />
  </svg>
);

export const IconRecordDot = (p: P) => (
  <svg {...solid(p)}>
    <circle cx="12" cy="12" r="8" />
  </svg>
);

export const IconHelp = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.4 9.6a2.7 2.7 0 1 1 3.9 2.4c-.9.5-1.3 1-1.3 1.9M12 16.8v.1" />
  </svg>
);

export const IconUndo = (p: P) => (
  <svg {...stroke(p)}>
    <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />
  </svg>
);

export const IconEarlier = (p: P) => (
  <svg {...solid(p)}>
    <path d="M11 6.4v11.2a.8.8 0 0 1-1.3.63L2.9 12.63a.8.8 0 0 1 0-1.26l6.8-5.6a.8.8 0 0 1 1.3.63zM20.5 6.4v11.2a.8.8 0 0 1-1.3.63l-6.8-5.6a.8.8 0 0 1 0-1.26l6.8-5.6a.8.8 0 0 1 1.3.63z" />
  </svg>
);

export const IconLater = (p: P) => (
  <svg {...solid(p)}>
    <path d="M13 6.4v11.2a.8.8 0 0 0 1.3.63l6.8-5.6a.8.8 0 0 0 0-1.26l-6.8-5.6a.8.8 0 0 0-1.3.63zM3.5 6.4v11.2a.8.8 0 0 0 1.3.63l6.8-5.6a.8.8 0 0 0 0-1.26l-6.8-5.6a.8.8 0 0 0-1.3.63z" />
  </svg>
);
