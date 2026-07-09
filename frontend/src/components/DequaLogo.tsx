import React from 'react';

interface DequaLogoProps {
  size?: number;
  className?: string;
  showBackground?: boolean;
}

const DequaLogo: React.FC<DequaLogoProps> = ({ size = 36, className = '', showBackground = true }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 100 100"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    <defs>
      <radialGradient id="dequa-bg" cx="38" cy="32" r="68" fx="38" fy="32" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0e2d6b" />
        <stop offset="55%" stopColor="#061430" />
        <stop offset="100%" stopColor="#020b1f" />
      </radialGradient>

      <linearGradient id="dequa-ring1" x1="18" y1="22" x2="82" y2="82" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.35" />
        <stop offset="30%" stopColor="#0ea5e9" stopOpacity="1" />
        <stop offset="68%" stopColor="#2563eb" stopOpacity="0.9" />
        <stop offset="100%" stopColor="#1e40af" stopOpacity="0.25" />
      </linearGradient>

      <linearGradient id="dequa-ring2" x1="82" y1="26" x2="18" y2="78" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.25" />
        <stop offset="38%" stopColor="#22d3ee" stopOpacity="0.88" />
        <stop offset="72%" stopColor="#0891b2" stopOpacity="0.7" />
        <stop offset="100%" stopColor="#0e7490" stopOpacity="0.15" />
      </linearGradient>

      <radialGradient id="dequa-ambient" cx="42" cy="40" r="48" fx="42" fy="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#1e4fbb" stopOpacity="0.55" />
        <stop offset="70%" stopColor="#0d2457" stopOpacity="0.2" />
        <stop offset="100%" stopColor="#020b1f" stopOpacity="0" />
      </radialGradient>

      <filter id="dequa-ring-glow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="1.4" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>

      <filter id="dequa-star-core" x="-150%" y="-150%" width="400%" height="400%">
        <feGaussianBlur stdDeviation="3" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>

      <filter id="dequa-halo" x="-80%" y="-80%" width="260%" height="260%">
        <feGaussianBlur stdDeviation="5" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>

    {/* Rounded background */}
    {showBackground && <rect width="100" height="100" rx="22" fill="url(#dequa-bg)" />}

    {/* Deep ambient glow blob */}
    <ellipse cx="44" cy="47" rx="38" ry="36" fill="url(#dequa-ambient)" />

    {/* Subtle secondary glow ring */}
    <circle cx="46" cy="53" r="32" stroke="#1e4fbb" strokeWidth="0.5" strokeOpacity="0.3" />

    {/* Main orbital ring — large circle */}
    <circle
      cx="46" cy="53" r="25"
      stroke="url(#dequa-ring1)"
      strokeWidth="2.8"
      filter="url(#dequa-ring-glow)"
    />

    {/* Tilted planetary ring — ellipse at ~−18° */}
    <ellipse
      cx="46" cy="53" rx="35" ry="11"
      stroke="url(#dequa-ring2)"
      strokeWidth="2.2"
      transform="rotate(-18 46 53)"
      filter="url(#dequa-ring-glow)"
    />

    {/* Particle dot trail (lower-right arc, pre-calculated) */}
    <circle cx="73.8" cy="58.5" r="1.15" fill="#7dd3fc" opacity="0.42" />
    <circle cx="75.2" cy="64.4" r="1.38" fill="#7dd3fc" opacity="0.53" />
    <circle cx="74.5" cy="70.5" r="1.6"  fill="#7dd3fc" opacity="0.62" />
    <circle cx="71.6" cy="76.0" r="1.82" fill="#93c5fd" opacity="0.70" />
    <circle cx="67.2" cy="80.3" r="2.05" fill="#93c5fd" opacity="0.76" />
    <circle cx="61.8" cy="83.0" r="1.65" fill="#bfdbfe" opacity="0.65" />
    <circle cx="56.0" cy="84.2" r="1.25" fill="#bfdbfe" opacity="0.52" />

    {/* Comet tail — long faint streak */}
    <line
      x1="37" y1="59" x2="70" y2="20"
      stroke="white" strokeWidth="1.1" strokeOpacity="0.18"
      strokeLinecap="round"
    />
    {/* Comet tail — brighter near star */}
    <line
      x1="54" y1="38" x2="70" y2="20"
      stroke="white" strokeWidth="1.8" strokeOpacity="0.52"
      strokeLinecap="round"
    />
    {/* Comet tail — brightest last segment */}
    <line
      x1="63" y1="28" x2="70" y2="20"
      stroke="white" strokeWidth="2.2" strokeOpacity="0.75"
      strokeLinecap="round"
    />

    {/* Star outer halo */}
    <circle cx="70" cy="20" r="7" fill="white" opacity="0.06" filter="url(#dequa-halo)" />

    {/* Star mid glow */}
    <circle cx="70" cy="20" r="4.5" fill="#e0f2fe" opacity="0.35" filter="url(#dequa-star-core)" />

    {/* Star body */}
    <circle cx="70" cy="20" r="2.4" fill="white" opacity="0.92" />

    {/* Star sparkle — 4-point cross */}
    <line x1="70" y1="14" x2="70" y2="26"   stroke="white" strokeWidth="0.75" strokeOpacity="0.9"  strokeLinecap="round" />
    <line x1="64" y1="20" x2="76" y2="20"   stroke="white" strokeWidth="0.75" strokeOpacity="0.9"  strokeLinecap="round" />
    <line x1="65.8" y1="15.8" x2="74.2" y2="24.2" stroke="white" strokeWidth="0.45" strokeOpacity="0.5" strokeLinecap="round" />
    <line x1="74.2" y1="15.8" x2="65.8" y2="24.2" stroke="white" strokeWidth="0.45" strokeOpacity="0.5" strokeLinecap="round" />
  </svg>
);

export default DequaLogo;
