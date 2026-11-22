import React from 'react';

export interface StandardKPIGridProps {
  children: React.ReactNode;
  columns?: 2 | 3 | 4 | 5 | 6;
  className?: string;
}

export const StandardKPIGrid: React.FC<StandardKPIGridProps> = ({
  children,
  columns = 4,
  className = '',
}) => {
  const colClasses = {
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
    5: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5',
    6: 'grid-cols-2 md:grid-cols-3 lg:grid-cols-6',
  }[columns];

  return (
    <div className={`grid ${colClasses} gap-5 sm:gap-6 lg:gap-6 ${className}`}>
      {children}
    </div>
  );
};
