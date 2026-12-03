import type { Theme } from '@/hooks/use-theme';
import { PrimitiveTokens, SemanticLightTokens } from '@/theme/tokens.generated';
import type { ToastPriority, ToastType } from '@/types/toast';

export interface ToastVisualTokens {
  surfaceBg: string;
  borderColor: string;
  badgeBg: string;
  badgeFg: string;
  titleColor: string;
  messageColor: string;
  dividerColor: string;
  actionTextColor: string;
  closeColor: string;
  liveRegion: 'polite' | 'assertive';
}

export const TOAST_DEFAULT_DURATIONS: Record<ToastType, number> = {
  success: 2800,
  info: 3000,
  reminder: 3500,
  warning: 3800,
  error: 4200,
};

export const TOAST_ACTION_DEFAULT_DURATION_MS = 5000;
export const TOAST_MAX_QUEUE_SIZE = 4;
export const TOAST_EXIT_DURATION_MS = PrimitiveTokens.motion.duration.fast;

export function getToastDefaultPriority(type: ToastType): ToastPriority {
  if (type === 'error') return 3;
  if (type === 'warning') return 2;
  return 1;
}

export function resolveToastVisuals(
  type: ToastType,
  theme: Pick<Theme, 'isDark' | 'colors'>,
  hasTitle: boolean
): ToastVisualTokens {
  // Apple-style floating dark HUD capsule using Routine Sathy obsidian/forest neutrals
  const surfaceBg = theme.isDark
    ? PrimitiveTokens.color.neutral[800]
    : SemanticLightTokens.color.bg.surfaceInverse;

  const borderColor = theme.isDark
    ? 'rgba(255, 255, 255, 0.14)'
    : 'rgba(255, 255, 255, 0.10)';

  const titleColor = PrimitiveTokens.color.neutral[0];
  const messageColor = hasTitle ? '#CFE3D6' : PrimitiveTokens.color.neutral[0];
  const dividerColor = 'rgba(255, 255, 255, 0.18)';
  const actionTextColor = PrimitiveTokens.color.sky[400];
  const closeColor = 'rgba(255, 255, 255, 0.68)';

  switch (type) {
    case 'error':
      return {
        surfaceBg,
        borderColor,
        badgeBg: PrimitiveTokens.color.rose[500],
        badgeFg: PrimitiveTokens.color.neutral[0],
        titleColor,
        messageColor,
        dividerColor,
        actionTextColor,
        closeColor,
        liveRegion: 'assertive',
      };

    case 'warning':
    case 'reminder':
      return {
        surfaceBg,
        borderColor,
        badgeBg: PrimitiveTokens.color.amber[400],
        badgeFg: PrimitiveTokens.color.neutral[950],
        titleColor,
        messageColor,
        dividerColor,
        actionTextColor,
        closeColor,
        liveRegion: type === 'warning' ? 'assertive' : 'polite',
      };

    case 'info':
      return {
        surfaceBg,
        borderColor,
        badgeBg: PrimitiveTokens.color.sky[400],
        badgeFg: PrimitiveTokens.color.neutral[950],
        titleColor,
        messageColor,
        dividerColor,
        actionTextColor,
        closeColor,
        liveRegion: 'polite',
      };

    case 'success':
    default:
      return {
        surfaceBg,
        borderColor,
        badgeBg: PrimitiveTokens.color.fern[500],
        badgeFg: PrimitiveTokens.color.neutral[0],
        titleColor,
        messageColor,
        dividerColor,
        actionTextColor,
        closeColor,
        liveRegion: 'polite',
      };
  }
}
