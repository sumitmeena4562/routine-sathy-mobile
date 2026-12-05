import type { Theme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';
import type { ToastPriority, ToastType } from '@/types/toast';

export interface ToastVisualTokens {
  surfaceBg: string;
  borderColor: string;
  badgeBg: string;
  badgeFg: string;
  titleColor: string;
  messageColor: string;
  chipBg: string;
  chipBorderColor: string;
  chipTextColor: string;
  repeatBg: string;
  repeatTextColor: string;
  dividerColor: string;
  actionTextColor: string;
  closeColor: string;
  liveRegion: 'polite' | 'assertive';
}

export const TOAST_DEFAULT_DURATIONS: Record<ToastType, number> = {
  success: 2800,
  info: 3000,
  plain: 2600,
  alarm: 3200,
  milestone: 3800,
  reminder: 3500,
  warning: 3800,
  loading: 0,
  error: 4500,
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
  // Routine Sathy pill surface: deep forest cardAlt in Dark Mode, crisp elevated white in Light Mode
  const surfaceBg = theme.isDark
    ? PrimitiveTokens.color.forest.cardAlt
    : theme.colors.surfaceElevated;

  // Uniform subtle hairline border across all toast types
  const borderColor = theme.isDark
    ? 'rgba(255, 255, 255, 0.09)'
    : 'rgba(11, 61, 46, 0.08)';

  const titleColor = theme.colors.text;
  const messageColor = hasTitle ? theme.colors.textSecondary : theme.colors.text;

  // Emerald pill chip used for "+20 pts" and "Undo" / "Turn on" actions
  const chipBg = theme.isDark ? 'rgba(30, 158, 90, 0.22)' : theme.colors.successMuted;
  const chipBorderColor = theme.isDark
    ? 'rgba(74, 222, 128, 0.28)'
    : theme.colors.successBorder;
  const chipTextColor = theme.isDark
    ? PrimitiveTokens.color.fern.accent
    : PrimitiveTokens.color.forest[700];

  const repeatBg = theme.isDark ? 'rgba(255, 255, 255, 0.10)' : theme.colors.surfaceAlt;
  const repeatTextColor = theme.colors.textSecondary;
  const dividerColor = theme.isDark ? 'rgba(255, 255, 255, 0.14)' : theme.colors.border;
  const actionTextColor = theme.isDark
    ? PrimitiveTokens.color.fern.accent
    : PrimitiveTokens.color.fern[600];
  const closeColor = theme.colors.textSecondary;

  switch (type) {
    case 'error':
      return {
        surfaceBg,
        borderColor,
        badgeBg: PrimitiveTokens.color.rose[500],
        badgeFg: PrimitiveTokens.color.neutral[0],
        titleColor,
        messageColor,
        chipBg,
        chipBorderColor,
        chipTextColor,
        repeatBg,
        repeatTextColor,
        dividerColor,
        actionTextColor: theme.isDark
          ? PrimitiveTokens.color.fern.accent
          : PrimitiveTokens.color.rose[700],
        closeColor,
        liveRegion: 'assertive',
      };

    case 'warning':
      return {
        surfaceBg,
        borderColor,
        badgeBg: PrimitiveTokens.color.amber[400],
        badgeFg: PrimitiveTokens.color.neutral[950],
        titleColor,
        messageColor,
        chipBg,
        chipBorderColor,
        chipTextColor,
        repeatBg,
        repeatTextColor,
        dividerColor,
        actionTextColor,
        closeColor,
        liveRegion: 'assertive',
      };

    case 'milestone':
      return {
        surfaceBg,
        borderColor,
        badgeBg: PrimitiveTokens.color.amber[400],
        badgeFg: PrimitiveTokens.color.neutral[950],
        titleColor,
        messageColor,
        chipBg,
        chipBorderColor,
        chipTextColor,
        repeatBg,
        repeatTextColor,
        dividerColor,
        actionTextColor,
        closeColor,
        liveRegion: 'polite',
      };

    case 'alarm':
    case 'reminder':
      return {
        surfaceBg,
        borderColor,
        badgeBg: PrimitiveTokens.color.purple[500],
        badgeFg: PrimitiveTokens.color.neutral[0],
        titleColor,
        messageColor,
        chipBg,
        chipBorderColor,
        chipTextColor,
        repeatBg,
        repeatTextColor,
        dividerColor,
        actionTextColor,
        closeColor,
        liveRegion: 'polite',
      };

    case 'info':
      return {
        surfaceBg,
        borderColor,
        badgeBg: theme.isDark ? PrimitiveTokens.color.sky[400] : PrimitiveTokens.color.sky[600],
        badgeFg: theme.isDark ? PrimitiveTokens.color.neutral[950] : PrimitiveTokens.color.neutral[0],
        titleColor,
        messageColor,
        chipBg,
        chipBorderColor,
        chipTextColor,
        repeatBg,
        repeatTextColor,
        dividerColor,
        actionTextColor,
        closeColor,
        liveRegion: 'polite',
      };

    case 'plain':
    case 'loading':
      return {
        surfaceBg,
        borderColor,
        badgeBg: 'transparent',
        badgeFg: theme.colors.textSecondary,
        titleColor,
        messageColor,
        chipBg,
        chipBorderColor,
        chipTextColor,
        repeatBg,
        repeatTextColor,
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
        chipBg,
        chipBorderColor,
        chipTextColor,
        repeatBg,
        repeatTextColor,
        dividerColor,
        actionTextColor,
        closeColor,
        liveRegion: 'polite',
      };
  }
}
