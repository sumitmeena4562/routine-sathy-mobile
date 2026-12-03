import type { Ionicons } from '@expo/vector-icons';

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'reminder';

export type ToastPriority = 1 | 2 | 3;

export interface ToastAction {
  /** Short CTA label rendered inside the toast (e.g. "Undo", "Retry"). */
  label: string;
  /** Executed at most once per toast instance when tapped. */
  onPress: () => void | Promise<void>;
  /** Accessibility hint override for the action button. */
  accessibilityHint?: string;
  /** Keep the toast visible after executing the action (defaults to false). */
  keepOpen?: boolean;
}

export interface ToastOptions {
  /** Optional bold heading shown above or before the message. */
  title?: string;
  /** Semantic category controlling colors, icon, default duration, and priority. */
  type?: ToastType;
  /** Override leading Ionicons glyph name (or pass null to hide icon). */
  icon?: keyof typeof Ionicons.glyphMap | null;
  /** Optional interactive action button (e.g. Undo / Retry). */
  action?: ToastAction;
  /** Auto-dismiss timeout in milliseconds. Ignored when persistent is true. */
  duration?: number;
  /** Keeps toast visible until dismissed manually or replaced. */
  persistent?: boolean;
  /** Allow manual close button and swipe-down dismissal (defaults to true). */
  dismissible?: boolean;
  /** Explicitly show or hide trailing close button (defaults to true only for persistent non-action toasts). */
  showCloseButton?: boolean;
  /** Allow tapping anywhere on a non-action toast to dismiss it (defaults to true when no action). */
  dismissOnPress?: boolean;
  /** Stable identifier used for in-place updates or deduplication. */
  id?: string;
  /** Deduplication / replacement group key when rapid updates refine the same feedback. */
  replaceKey?: string;
  /** Explicit queue preemption priority (error=3, warning=2, info/success/reminder=1). */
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
  reminder: ToastShorthandMethod;
  dismiss: (id?: string) => void;
  dismissAll: () => void;
  pause: (id?: string) => void;
  resume: (id?: string) => void;
}
