import {
  TOAST_ACTION_DEFAULT_DURATION_MS,
  TOAST_DEFAULT_DURATIONS,
  TOAST_MAX_QUEUE_SIZE,
  getToastDefaultPriority,
} from '@/components/ui/toastConfig';
import type { ToastRecord, ToastShowInput } from '@/types/toast';

export type ToastPhase = 'visible' | 'exiting';

export interface ActiveToastSlot {
  toast: ToastRecord;
  phase: ToastPhase;
}

export interface ToastQueueState {
  active: ActiveToastSlot | null;
  queue: ToastRecord[];
  nextSeq: number;
}

export function createInitialToastQueueState(): ToastQueueState {
  return {
    active: null,
    queue: [],
    nextSeq: 1,
  };
}

export function buildToastRecord(
  input: ToastShowInput,
  seq: number,
  now: number = Date.now()
): ToastRecord {
  const type = input.type ?? 'success';
  const defaultDuration = input.action
    ? Math.max(TOAST_DEFAULT_DURATIONS[type], TOAST_ACTION_DEFAULT_DURATION_MS)
    : TOAST_DEFAULT_DURATIONS[type];
  const persistent = Boolean(
    input.persistent ||
      input.duration === 0 ||
      input.duration === Infinity ||
      (defaultDuration === 0 && input.duration === undefined)
  );
  const duration = persistent
    ? 0
    : typeof input.duration === 'number' && input.duration > 0
      ? input.duration
      : defaultDuration;

  const trimmedTitle = input.title?.trim() ? input.title.trim() : undefined;
  const id = input.id ?? `toast_${now}_${seq}`;
  const dismissible = input.dismissible ?? true;

  return {
    id,
    title: trimmedTitle,
    message: input.message,
    type,
    icon: input.icon,
    pointsBadge: input.pointsBadge,
    repeatCount: input.repeatCount,
    incrementRepeat: input.incrementRepeat,
    action: input.action,
    duration,
    persistent,
    dismissible,
    showCloseButton: input.showCloseButton ?? (persistent && !input.action && dismissible && type !== 'loading'),
    dismissOnPress: input.dismissOnPress ?? (!input.action && dismissible),
    replaceKey: input.replaceKey,
    priority: input.priority ?? getToastDefaultPriority(type),
    onDismiss: input.onDismiss,
    createdAt: now,
    version: 1,
  };
}

function isExactContentDuplicate(a: ToastRecord, b: ToastRecord): boolean {
  return (
    a.type === b.type &&
    (a.title ?? '') === (b.title ?? '') &&
    a.message === b.message &&
    Boolean(a.action) === Boolean(b.action) &&
    (a.action?.label ?? '') === (b.action?.label ?? '')
  );
}

function insertByPriority(queue: ToastRecord[], incoming: ToastRecord): ToastRecord[] {
  const filtered = queue.filter((item) => {
    if (incoming.replaceKey && item.replaceKey === incoming.replaceKey) {
      return false;
    }
    if (item.id === incoming.id || isExactContentDuplicate(item, incoming)) {
      return false;
    }
    return true;
  });

  const nextQueue = [...filtered];
  const insertAt = nextQueue.findIndex((item) => incoming.priority > item.priority);
  if (insertAt === -1) {
    nextQueue.push(incoming);
  } else {
    nextQueue.splice(insertAt, 0, incoming);
  }

  // Keep queue bounded by dropping the lowest-priority oldest trailing item if overflow occurs
  while (nextQueue.length > TOAST_MAX_QUEUE_SIZE) {
    let dropIndex = nextQueue.length - 1;
    let lowestPriority = nextQueue[dropIndex].priority;
    for (let i = nextQueue.length - 2; i >= 0; i--) {
      if (nextQueue[i].priority < lowestPriority) {
        lowestPriority = nextQueue[i].priority;
        dropIndex = i;
      }
    }
    nextQueue.splice(dropIndex, 1);
  }

  return nextQueue;
}

export interface EnqueueResult {
  state: ToastQueueState;
  toastId: string;
  shouldRestartTimer: boolean;
}

export function enqueueToast(
  state: ToastQueueState,
  input: ToastShowInput,
  now: number = Date.now()
): EnqueueResult {
  const record = buildToastRecord(input, state.nextSeq, now);
  const nextSeq = state.nextSeq + 1;

  // Case 1: Nothing active -> show immediately
  if (!state.active) {
    return {
      state: {
        active: { toast: record, phase: 'visible' },
        queue: state.queue,
        nextSeq,
      },
      toastId: record.id,
      shouldRestartTimer: true,
    };
  }

  const activeToast = state.active.toast;
  const activePhase = state.active.phase;

  // Case 2: Matches current active toast by explicit id, replaceKey, or exact duplicate content
  const matchesIdOrReplaceKey =
    (input.id !== undefined && activeToast.id === input.id) ||
    (Boolean(record.replaceKey) && activeToast.replaceKey === record.replaceKey);

  if (activePhase === 'visible' && (matchesIdOrReplaceKey || isExactContentDuplicate(activeToast, record))) {
    const matchesMessageAndType =
      activeToast.type === record.type &&
      activeToast.message === record.message &&
      (activeToast.title ?? '') === (record.title ?? '');
    const shouldBumpRepeat = Boolean(record.incrementRepeat && matchesMessageAndType);
    const nextRepeat = shouldBumpRepeat
      ? (activeToast.repeatCount ?? 1) + 1
      : record.repeatCount;
    const updated: ToastRecord = {
      ...record,
      id: activeToast.id,
      repeatCount: nextRepeat,
      version: activeToast.version + 1,
    };
    return {
      state: {
        active: { toast: updated, phase: 'visible' },
        queue: state.queue,
        nextSeq,
      },
      toastId: updated.id,
      shouldRestartTimer: true,
    };
  }

  // Case 3: Incoming toast has higher priority while active toast is visible -> preempt cleanly
  if (activePhase === 'visible' && record.priority > activeToast.priority) {
    const prioritizedQueue = insertByPriority(state.queue, record);
    return {
      state: {
        active: { toast: activeToast, phase: 'exiting' },
        queue: prioritizedQueue,
        nextSeq,
      },
      toastId: record.id,
      shouldRestartTimer: false,
    };
  }

  // Case 4: Queue while current toast completes or exits
  return {
    state: {
      active: state.active,
      queue: insertByPriority(state.queue, record),
      nextSeq,
    },
    toastId: record.id,
    shouldRestartTimer: false,
  };
}

export function requestDismissToast(
  state: ToastQueueState,
  targetId?: string
): { state: ToastQueueState; startedExit: boolean } {
  // Remove matching queued item if targetId points to a waiting toast
  if (targetId && state.active?.toast.id !== targetId) {
    const remainingQueue = state.queue.filter((item) => item.id !== targetId);
    if (remainingQueue.length !== state.queue.length) {
      return {
        state: { ...state, queue: remainingQueue },
        startedExit: false,
      };
    }
    return { state, startedExit: false };
  }

  if (!state.active || state.active.phase === 'exiting') {
    return { state, startedExit: false };
  }

  return {
    state: {
      ...state,
      active: { toast: state.active.toast, phase: 'exiting' },
    },
    startedExit: true,
  };
}

export function dismissAllToasts(state: ToastQueueState): ToastQueueState {
  if (!state.active) {
    return state.queue.length > 0 ? { ...state, queue: [] } : state;
  }
  return {
    ...state,
    queue: [],
    active: { toast: state.active.toast, phase: 'exiting' },
  };
}

export function completeToastExit(
  state: ToastQueueState,
  exitedToastId: string
): { state: ToastQueueState; dismissedToast: ToastRecord | null; promotedToast: ToastRecord | null } {
  if (!state.active || state.active.toast.id !== exitedToastId) {
    return { state, dismissedToast: null, promotedToast: null };
  }

  const dismissedToast = state.active.toast;
  const [nextToast, ...restQueue] = state.queue;

  if (nextToast) {
    return {
      state: {
        ...state,
        active: { toast: nextToast, phase: 'visible' },
        queue: restQueue,
      },
      dismissedToast,
      promotedToast: nextToast,
    };
  }

  return {
    state: {
      ...state,
      active: null,
      queue: [],
    },
    dismissedToast,
    promotedToast: null,
  };
}
