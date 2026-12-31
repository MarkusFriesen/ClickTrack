/**
 * The first paint, before any script runs: oak with the mark, exactly like the launch screens (the iOS launch
 * images are drawn with the mark at this size), and the app's name below. The name hangs under the mark without moving
 * it, so on iOS it only joins the picture. The app hides it all once it knows what to show (html[data-ready]).
 */
export function Splash() {
  return (
    <div id="splash" aria-hidden="true">
      <svg viewBox="0 0 512 512" width="160" height="160">
        <rect x="106" y="64" width="300" height="356" rx="18" fill="#efe9dc" />
        <rect x="240" y="154" width="52" height="210" rx="3" fill="#1c1712" />
        <path d="M194 176 266 154" stroke="#1c1712" strokeWidth="52" strokeLinecap="round" />
        <rect x="182" y="346" width="156" height="36" rx="3" fill="#1c1712" />
        <path
          d="M134 86l28 18-28 18"
          fill="none"
          stroke="#8a6a2a"
          strokeWidth="14"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="66" y="443" width="380" height="18" rx="2" fill="#c9a45c" />
      </svg>
      <span>ClickTrack</span>
    </div>
  );
}
