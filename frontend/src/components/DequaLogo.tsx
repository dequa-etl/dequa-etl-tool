import React from 'react';

interface DequaLogoProps {
  size?: number | 'sm' | 'md' | 'lg';
  className?: string;
  theme?: 'light' | 'dark' | string;
  showBackground?: boolean;
}

const DequaLogo: React.FC<DequaLogoProps> = ({
  size = 32,
  className = '',
  theme,
  showBackground
}) => {
  const numericSize = typeof size === 'number'
    ? size
    : size === 'sm'
    ? 24
    : size === 'lg'
    ? 48
    : 36;
  const isDark = theme === 'dark';
  const mainBarFill = isDark ? '#818CF8' : '#23234A';
  const accentBarFill = '#7F77DD';

  return (
    <svg
      width={numericSize}
      height={numericSize}
      viewBox="32 32 76 76"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Dequa"
    >
      {showBackground && (
        <rect x="32" y="32" width="76" height="76" rx="16" fill={isDark ? '#0D1117' : '#FFFFFF'} />
      )}
      <rect x="37" y="35" width="14" height="70" rx="7" fill={mainBarFill} />
      <rect x="57" y="36" width="19" height="4" rx="2" fill={accentBarFill} />
      <rect x="57" y="44" width="34" height="4" rx="2" fill={accentBarFill} />
      <rect x="57" y="52" width="41" height="4" rx="2" fill={accentBarFill} />
      <rect x="57" y="60" width="45" height="4" rx="2" fill={accentBarFill} />
      <rect x="57" y="68" width="46" height="4" rx="2" fill={mainBarFill} />
      <rect x="57" y="76" width="45" height="4" rx="2" fill={accentBarFill} />
      <rect x="57" y="84" width="41" height="4" rx="2" fill={accentBarFill} />
      <rect x="57" y="92" width="34" height="4" rx="2" fill={accentBarFill} />
      <rect x="57" y="100" width="19" height="4" rx="2" fill={accentBarFill} />
    </svg>
  );
};

export default DequaLogo;

