import type { Ionicons } from '@expo/vector-icons';

export type ToastType =
  | 'success'
  | 'error'
  | 'warning'
  | 'info'
  | 'plain'
  | 'alarm'
  | 'milestone'
  | 'loading'
  | 'reminder';

export type ToastPriority = 1 | 2 | 3;

export interface ToastAction {
  /** Short CTA label rendered inside the toast (e.g. "Undo", "Retry", "Turn on"). */
  label: string;
  /** Executed at most once per toast instance when tapped. */
  onPress: () => void | Promise<void>;
  /** Visual style for the CTA: 'pill' (emerald chip like Undo/Turn on) or 'text' (inline link like Retry). */
  variant?: 'pill' | 'text';
  /** Accessibility hint override for the action button. */
  accessibilityHint?: string;
  /** Keep the toast visible after executing the action (defaults to false). */
  keepOpen?: boolean;
}

export interface ToastOptions {
  /** Optional bold heading shown above the subtitle message. */
  title?: string;
  /** Semantic category controlling icon dot, border, default duration, and priority. */
  type?: ToastType;
  /** Override leading Ionicons glyph name (or pass null to hide icon). */
  icon?: keyof typeof Ionicons.glyphMap | null;
  /** Optional emerald points badge shown inline (e.g. "+20 pts", "+30 pts"). */
  pointsBadge?: string;
  /** Optional explicit repeat counter badge (e.g. 2 renders "×2"). */
  repeatCount?: number;
  /** Automatically increment ×N counter when replacing via replaceKey / duplicate. */
  incrementRepeat?: boolean;
  /** Optional interactive action button (e.g. Undo / Retry / Turn on). */
  action?: ToastAction;
  /** Auto-dismiss timeout in milliseconds. Ignored when persistent is true. */
  duration?: number;
  /** Keeps toast visible until dismissed manually or replaced. */
  persistent?: boolean;
  /** Allow manual close button and swipe-down dismissal (defaults to true). */
  dismissible?: boolean;
  /** Explicitly show or hide trailing close button (defaults to true for persistent non-action toasts). */
  showCloseButton?: boolean;
  /** Allow tapping anywhere on a non-action toast to dismiss it (defaults to true when no action). */
  dismissOnPress?: boolean;
  /** Stable identifier used for in-place updates or deduplication. */
  id?: string;
  /** Deduplication / replacement group key when rapid updates refine the same feedback. */
  replaceKey?: string;
  /** Explicit queue preemption priority (error=3, warning=2, others=1). */
  priority?: ToastPriority;
  /** Optional callback fired when toast exits cleanly. */
  onDismiss?: () => void;
}

export interface ToastShowInput extends ToastOptions {
  message: string;
}

export interface ToastRecord {
  id: string;
  title?: string;
  message: string;
  type: ToastType;
  icon?: keyof typeof Ionicons.glyphMap | null;
  pointsBadge?: string;
  repeatCount?: number;
  incrementRepeat?: boolean;
  action?: ToastAction;
  duration: number;
  persistent: boolean;
  dismissible: boolean;
  showCloseButton: boolean;
  dismissOnPress: boolean;
  replaceKey?: string;
  priority: ToastPriority;
  onDismiss?: () => void;
  createdAt: number;
  version: number;
}

export type ToastShorthandMethod = (
  message: string,
  options?: Omit<ToastOptions, 'type'>
) => string;

export interface ToastApi {
  show: (input: ToastShowInput) => string;
  success: ToastShorthandMethod;
  error: ToastShorthandMethod;
  warning: ToastShorthandMethod;
  info: ToastShorthandMethod;
  plain: ToastShorthandMethod;
  alarm: ToastShorthandMethod;
  milestone: ToastShorthandMethod;
  loading: ToastShorthandMethod;
  reminder: ToastShorthandMethod;
  dismiss: (id?: string) => void;
  dismissAll: () => void;
  pause: (id?: string) => void;
  resume: (id?: string) => void;
}
