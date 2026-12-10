'use client';

import type { LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'primary' | 'outline' | 'warm' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconPosition?: 'left' | 'right';
  children?: ReactNode;
  /** 功能尚未開放（等待後端 API）時傳入提示文字：按鈕改虛線框、不可點，滑鼠停留顯示此文字（見 DESIGN.md「Coming Soon」） */
  comingSoon?: string;
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'bg-brand-blue text-white border border-transparent hover:bg-brand-blue-dark focus-visible:ring-brand-blue/30',
  outline: 'bg-white text-brand-blue border border-brand-blue hover:bg-brand-blue/5 focus-visible:ring-brand-blue/20',
  warm: 'bg-brand-tan text-white border border-transparent hover:bg-brand-tan-dark focus-visible:ring-brand-tan-dark/40',
  ghost: 'bg-white text-neutral-dark border border-neutral-blue-gray/50 hover:bg-surface-cream focus-visible:ring-neutral-blue-gray/50',
  danger: 'bg-semantic-error text-white border border-transparent hover:brightness-95 focus-visible:ring-semantic-error/30',
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  // min-h 僅補手機觸控熱區（44px／40px 標準），padding／字級不變；桌機（nav 斷點以上）維持原本較緊湊的高度
  sm: 'px-3 py-1.5 text-[13px] gap-1.5 min-h-10 nav:min-h-0',
  md: 'px-4 py-2 text-sm gap-1.5 min-h-11 nav:min-h-0',
  lg: 'px-6 py-3 text-base gap-2',
};

const ICON_SIZE: Record<ButtonSize, number> = { sm: 14, md: 16, lg: 18 };

// 尚未開放：不論原 variant 一律中性虛線框；不吃 disabled 的 45% 透明度，靠虛線與一般 disabled 區分
const COMING_SOON_CLASS =
  'inline-flex items-center justify-center whitespace-nowrap rounded-md font-semibold outline-none cursor-not-allowed bg-white text-neutral-mid border border-dashed border-neutral-blue-gray';

/** 產生與 Button 一致的樣式 class，供需要用其他元素（如 next/link 的 <Link>）呈現按鈕外觀的場景使用 */
export function buttonClassName(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className = '') {
  return `inline-flex items-center justify-center whitespace-nowrap rounded-md font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-45 ${VARIANT_CLASS[variant]} ${SIZE_CLASS[size]} ${className}`;
}

export default function Button({
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconPosition = 'left',
  disabled,
  className = '',
  children,
  comingSoon,
  ...rest
}: ButtonProps) {
  // 尚未開放的按鈕不綁點擊事件，避免呼叫端遺留的 onClick 仍可經鍵盤或程式觸發
  if (comingSoon) {
    const { onClick: _onClick, title: _title, ...passthrough } = rest;
    return (
      <button disabled title={comingSoon} className={`${COMING_SOON_CLASS} ${SIZE_CLASS[size]} ${className}`} {...passthrough}>
        {Icon && iconPosition === 'left' && <Icon size={ICON_SIZE[size]} />}
        {children}
        {Icon && iconPosition === 'right' && <Icon size={ICON_SIZE[size]} />}
      </button>
    );
  }
  return (
    <button
      disabled={disabled}
      className={buttonClassName(variant, size, className)}
      {...rest}
    >
      {Icon && iconPosition === 'left' && <Icon size={ICON_SIZE[size]} />}
      {children}
      {Icon && iconPosition === 'right' && <Icon size={ICON_SIZE[size]} />}
    </button>
  );
}
