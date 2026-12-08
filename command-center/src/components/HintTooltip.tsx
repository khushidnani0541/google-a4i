import React from 'react';
import { HelpCircle } from 'lucide-react';

interface HintTooltipProps {
  text: string;
  children: React.ReactNode;
  position?: 'top' | 'bottom';
  align?: 'left' | 'center' | 'right';
  className?: string;
}

export const HintTooltip: React.FC<HintTooltipProps> = ({
  text,
  children,
  position = 'top',
  align = 'center',
  className = 'inline-flex',
}) => {
  const posClasses =
    position === 'bottom' ? 'top-full mt-1.5' : 'bottom-full mb-1.5';
  const alignClasses =
    align === 'left'
      ? 'left-0'
      : align === 'right'
      ? 'right-0'
      : 'left-1/2 -translate-x-1/2';

  return (
    <span className={`relative group ${className}`} title={text}>
      {children}
      <span
        role="tooltip"
        className={`pointer-events-none invisible opacity-0 group-hover:visible group-hover:opacity-100 has-[:focus-visible]:visible has-[:focus-visible]:opacity-100 transition-opacity duration-150 absolute ${posClasses} ${alignClasses} z-50 w-max max-w-64 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-normal leading-snug text-white shadow-md whitespace-normal text-left`}
      >
        {text}
      </span>
    </span>
  );
};

interface InfoHintProps {
  text: string;
  position?: 'top' | 'bottom';
  align?: 'left' | 'center' | 'right';
  label?: string;
}

export const InfoHint: React.FC<InfoHintProps> = ({
  text,
  position = 'top',
  align = 'center',
  label = 'More details',
}) => {
  return (
    <HintTooltip text={text} position={position} align={align}>
      <button
        type="button"
        aria-label={`${label}: ${text}`}
        className="inline-flex items-center justify-center rounded text-slate-400 hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 cursor-help"
      >
        <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </HintTooltip>
  );
};
