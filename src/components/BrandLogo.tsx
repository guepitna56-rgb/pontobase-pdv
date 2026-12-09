import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  subtitle?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showText = true,
  subtitle,
}) => {
  const iconSize =
    size === 'lg' ? 'h-12 w-12' : size === 'sm' ? 'h-8 w-8' : 'h-10 w-10';

  return (
    <div className="inline-flex items-center gap-3">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 512 512"
        fill="none"
        className={`${iconSize} shrink-0 drop-shadow-sm`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="pb-logo-bg" x1="64" y1="48" x2="448" y2="464" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <linearGradient id="pb-logo-em" x1="160" y1="140" x2="380" y2="380" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
        </defs>
        <rect width="512" height="512" rx="116" fill="url(#pb-logo-bg)" />
        <rect x="20" y="20" width="472" height="472" rx="98" stroke="#334155" strokeWidth="4" opacity="0.55" />
        <path
          d="M156 144H268C316 144 352 178 352 224C352 270 316 304 268 304H208V368H156V144ZM208 192V256H264C285 256 300 242 300 224C300 206 285 192 264 192H208Z"
          fill="#F8FAFC"
        />
        <rect x="246" y="330" width="110" height="38" rx="19" fill="url(#pb-logo-em)" />
        <circle cx="337" cy="349" r="9" fill="#ECFDF5" />
      </svg>

      {showText && (
        <div className="text-left leading-tight">
          <div className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            PontoBase <span className="font-semibold text-emerald-600 dark:text-emerald-400">PDV</span>
          </div>
          {subtitle && (
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
