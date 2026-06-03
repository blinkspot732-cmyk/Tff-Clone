import { CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface VerifiedBadgeProps {
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  className?: string;
}

export function VerifiedBadge({ size = 'sm', showLabel = false, className }: VerifiedBadgeProps) {
  const iconSize = size === 'sm' ? 12 : size === 'md' ? 14 : 18;
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <CheckCircle2 size={iconSize} className="text-pink-500 fill-pink-500 stroke-white" strokeWidth={1.5} />
      {showLabel && (
        <span className="text-xs font-semibold text-pink-600 bg-pink-50 px-1.5 py-0.5 rounded-full border border-pink-200">
          Verified
        </span>
      )}
    </span>
  );
}
