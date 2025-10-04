import React from 'react';
import clsx from 'clsx';

const LoadingSpinner = ({ 
  size = 'medium', 
  color = 'primary', 
  text = null,
  className = '' 
}) => {
  const sizeClasses = {
    small: 'w-4 h-4',
    medium: 'w-6 h-6',
    large: 'w-8 h-8',
    'extra-large': 'w-12 h-12'
  };

  const colorClasses = {
    primary: 'text-blue-600',
    secondary: 'text-gray-600',
    success: 'text-green-600',
    warning: 'text-yellow-600',
    danger: 'text-red-600',
    white: 'text-white'
  };

  return (
    <div className={clsx('flex flex-col items-center justify-center', className)}>
      <div className="relative">
        <div className={clsx(
          'animate-spin rounded-full border-2 border-gray-200',
          'border-t-current',
          sizeClasses[size],
          colorClasses[color]
        )}></div>
        <div className={clsx(
          'absolute inset-0 animate-spin rounded-full border-2 border-transparent',
          'border-t-current opacity-25',
          sizeClasses[size],
          colorClasses[color]
        )}></div>
      </div>
      {text && (
        <p className="mt-2 text-sm text-gray-600 animate-pulse">
          {text}
        </p>
      )}
    </div>
  );
};

export default LoadingSpinner;
