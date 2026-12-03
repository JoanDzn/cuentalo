import React from 'react';

interface CuentaloLogoProps {
  className?: string;
  title?: string;
}

export const CuentaloLogo: React.FC<CuentaloLogoProps> = ({
  className = 'w-9 h-9 text-gray-900 dark:text-white',
  title = 'Cuéntalo'
}) => (
  <svg
    version="1.0"
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 500 500"
    preserveAspectRatio="xMidYMid meet"
    className={className}
    role="img"
    aria-label={title}
  >
    <title>{title}</title>
    <g
      transform="translate(0.000000,500.000000) scale(0.100000,-0.100000)"
      fill="currentColor"
      stroke="none"
    >
      <path d="M2255 4740 c-214 -28 -440 -131 -650 -298 -92 -73 -1079 -1056 -1158 -1152 -87 -107 -185 -260 -220 -343 -58 -138 -36 -253 61 -321 35 -25 55 -31 111 -34 59 -4 77 0 142 28 297 128 537 180 782 167 179 -9 384 -61 532 -134 184 -92 201 -107 940 -843 698 -695 700 -697 785 -739 109 -53 210 -75 312 -67 86 7 193 40 265 81 52 30 540 508 629 616 108 131 168 310 167 494 -1 156 -44 287 -139 423 -63 90 -1918 1943 -1997 1996 -164 107 -361 151 -562 126z" />
      <path d="M830 2338 c-180 -25 -328 -106 -489 -267 -123 -124 -212 -275 -267 -457 -26 -82 -28 -102 -28 -259 0 -155 3 -178 26 -255 36 -116 78 -207 141 -304 183 -279 438 -461 776 -554 l96 -27 934 -3 c1033 -3 991 -5 1081 61 26 20 57 56 75 88 25 45 30 65 30 124 0 138 27 105 -609 744 -314 315 -618 616 -676 668 -275 251 -584 408 -870 443 -96 11 -129 11 -220 -2z" />
    </g>
  </svg>
);

export default CuentaloLogo;
