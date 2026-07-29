import React from 'react';

interface DequaLogoProps {
  size?: number;
  className?: string;
  theme?: 'light' | 'dark' | string;
  showBackground?: boolean;
}

const DequaLogo: React.FC<DequaLogoProps> = ({
  size = 48,
  className = '',
  theme,
  showBackground
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 140 140"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Dequa"
    >
      <rect x="37" y="35" width="14" height="70" rx="7" fill="#23234A" />
      <rect x="57" y="36" width="19" height="4" rx="2" fill="#7F77DD" />
      <rect x="57" y="44" width="34" height="4" rx="2" fill="#7F77DD" />
      <rect x="57" y="52" width="41" height="4" rx="2" fill="#7F77DD" />
      <rect x="57" y="60" width="45" height="4" rx="2" fill="#7F77DD" />
      <rect x="57" y="68" width="46" height="4" rx="2" fill="#23234A" />
      <rect x="57" y="76" width="45" height="4" rx="2" fill="#7F77DD" />
      <rect x="57" y="84" width="41" height="4" rx="2" fill="#7F77DD" />
      <rect x="57" y="92" width="34" height="4" rx="2" fill="#7F77DD" />
      <rect x="57" y="100" width="19" height="4" rx="2" fill="#7F77DD" />
    </svg>
  );
};

export default DequaLogo;
