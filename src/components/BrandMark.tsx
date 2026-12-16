import React from 'react';

/** 轻步品牌标：暖褐方块里一段上行台阶 + 鼠尾草绿终点圆点 */
export const BrandMark: React.FC<{ size?: number; className?: string }> = ({
  size = 36,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 512 512"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <rect width="512" height="512" rx="128" fill="#27241F" />
    <path
      d="M120 368H200V296H280V224H360"
      stroke="#FFFFFF"
      strokeWidth="44"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="372" cy="148" r="40" fill="#5D966E" />
  </svg>
);
