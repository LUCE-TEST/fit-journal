import React from 'react';

interface BrandMarkProps {
  className?: string;
}

/**
 * 轻步健身统一主标：阶梯轮廓与落点圆点
 */
export const BrandMark: React.FC<BrandMarkProps> = ({ className = 'h-5 w-5' }) => {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M12 48H24V36H36V24H48V16H52"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="49" cy="16" r="5" fill="#E5B068" />
    </svg>
  );
};
