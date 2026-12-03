import React, { useState, useEffect } from 'react';
import { Banknote, Bitcoin, Landmark, Wallet as WalletIcon } from 'lucide-react';
import { WalletType } from '../types';
import { findInstitution, InstitutionPreset } from '../utils/institutions';

interface InstitutionLogoProps {
  institutionCode?: string | null;
  name?: string | null;
  type?: WalletType;
  preset?: InstitutionPreset | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  xs: { box: 'w-6 h-6 rounded-full', img: 'w-4 h-4', icon: 13 },
  sm: { box: 'w-8 h-8 rounded-xl', img: 'w-5 h-5', icon: 15 },
  md: { box: 'w-10 h-10 rounded-2xl', img: 'w-6 h-6', icon: 18 },
  lg: { box: 'w-11 h-11 rounded-2xl', img: 'w-7 h-7', icon: 20 },
};

export const InstitutionLogo: React.FC<InstitutionLogoProps> = ({
  institutionCode,
  name,
  type = 'bank',
  preset,
  size = 'md',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const resolved = preset ?? findInstitution(institutionCode, name);
  const dims = SIZE_MAP[size];

  useEffect(() => {
    setImgFailed(false);
  }, [resolved?.logo]);

  if (resolved && !imgFailed && type !== 'cash') {
    return (
      <div
        className={`${dims.box} flex items-center justify-center shrink-0 overflow-hidden border border-neutral-200/70 dark:border-white/10 ${className}`}
        style={{ backgroundColor: resolved.logoBg || '#FFFFFF' }}
      >
        <img
          src={resolved.logo}
          alt={resolved.name}
          decoding="async"
          onError={() => setImgFailed(true)}
          className={`${dims.img} object-contain`}
        />
      </div>
    );
  }

  // Fallback monochrome badge for Cash or custom unbranded accounts
  const FallbackIcon =
    type === 'cash'
      ? Banknote
      : type === 'crypto'
        ? Bitcoin
        : type === 'bank'
          ? Landmark
          : WalletIcon;

  return (
    <div
      className={`${dims.box} bg-neutral-200/80 dark:bg-white/[0.08] border border-neutral-300/50 dark:border-white/10 text-neutral-900 dark:text-white flex items-center justify-center shrink-0 ${className}`}
    >
      <FallbackIcon size={dims.icon} strokeWidth={2} />
    </div>
  );
};

export default InstitutionLogo;
