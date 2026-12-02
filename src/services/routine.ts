import { api } from './api';
import { formatLocalDate } from '@/utils/dateTime';
import type {
  HabitItem,
  RoutineData,
  RoutineStats,
  SaveRoutineInput,
  UserGoals,
} from '@/types/routine';

let routineMutationSeq = 0;

export function getRoutineMutationSeq(): number {
  return routineMutationSeq;
}

function markRoutineMutated(): void {
  routineMutationSeq += 1;
}

export function getTodayDateString(): string {
  return formatLocalDate(new Date());
}

export interface RoutineRequestOptions {
  token?: string;
  skipAuthRefresh?: boolean;
}

/**
 * Builds an owner-bound Axios request config for routine endpoints.
 * Ensures explicit tokens bind Authorization directly without ambient-session
 * fallback and disable 401 refresh replay by default.
 */
function buildRoutineRequestConfig(options?: RoutineRequestOptions) {
  if (options?.token !== undefined) {
    const trimmedToken = options.token.trim();
    if (!trimmedToken) {
      throw new Error('Explicit authentication token must be non-empty.');
    }
    return {
      headers: { Authorization: `Bearer ${trimmedToken}` },
      _skipAuthRefresh: options.skipAuthRefresh ?? true,
    };
  }

  if (options?.skipAuthRefresh) {
    return {
      headers: undefined,
      _skipAuthRefresh: true,
    };
  }

  return undefined;
}

export const routineService = {
  /**
   * Fetches today's routine for the logged-in user.
   * Returns RoutineData if logged, or null if no routine exists yet.
   * Optional token/skipAuthRefresh binds the request to a verified session
   * and prevents 401 cross-account refresh/replay.
   */
  async getTodayRoutine(
    dateString?: string,
    options?: RoutineRequestOptions
  ): Promise<RoutineData | null> {
    const date = dateString || getTodayDateString();
    const requestConfig = buildRoutineRequestConfig(options);
    const response = await api.get<{ data: RoutineData | null; message?: string }>(
      `/routines/today?date=${date}`,
      requestConfig
    );
    return response.data.data;
  },

  /**
   * Creates or updates a routine for a specific date.
   * Score is calculated on the server.
   * Optional token binds the request explicitly to a verified user session (used for secure offline flush).
   * Token-bound requests automatically disable 401 token refresh retry (_skipAuthRefresh) to prevent
   * cross-account replay under a switched account's credentials.
   */
  async saveRoutine(
    input: SaveRoutineInput,
    options?: RoutineRequestOptions
  ): Promise<RoutineData> {
    const payload = {
      ...input,
      date: input.date || getTodayDateString(),
    };
    const requestConfig = buildRoutineRequestConfig(options);
    const response = await api.post<{ data: RoutineData; message?: string }>(
      '/routines',
      payload,
      requestConfig
    );
    markRoutineMutated();
    return response.data.data;
  },

  /**
   * Retrieves active habit definitions configured for the user.
   */
  async getUserHabits(): Promise<HabitItem[]> {
    const response = await api.get<{ success: boolean; habits: HabitItem[] }>(
      '/auth/habits'
    );
    return response.data.habits || [];
  },

  /**
   * Updates or saves custom habit definitions for the user.
   * Optional token/skipAuthRefresh binds the request to a verified session
   * and prevents 401 cross-account refresh/replay.
   */
  async updateUserHabits(
    habits: HabitItem[],
    options?: RoutineRequestOptions
  ): Promise<HabitItem[]> {
    const requestConfig = buildRoutineRequestConfig(options);
    const response = await api.put<{ success: boolean; habits: HabitItem[] }>(
      '/auth/habits',
      { habits },
      requestConfig
    );
    markRoutineMutated();
    return response.data.habits || [];
  },

  /**
   * Retrieves default targets/goals for the user.
   * Optional token/skipAuthRefresh binds the request to a verified session
   * and prevents 401 cross-account refresh/replay.
   */
  async getUserGoals(
    options?: RoutineRequestOptions
  ): Promise<UserGoals> {
    const requestConfig = buildRoutineRequestConfig(options);
    const response = await api.get<{ success: boolean; goals: UserGoals }>(
      '/auth/goals',
      requestConfig
    );
    return response.data.goals;
  },

  /**
   * Updates default targets/goals for the user.
   * Optional token/skipAuthRefresh binds the request to a verified session
   * and prevents 401 cross-account refresh/replay.
   */
  async updateUserGoals(
    goals: Partial<UserGoals>,
    options?: RoutineRequestOptions
  ): Promise<UserGoals> {
    const requestConfig = buildRoutineRequestConfig(options);
    const response = await api.put<{ success: boolean; goals: UserGoals }>(
      '/auth/goals',
      goals,
      requestConfig
    );
    markRoutineMutated();
    return response.data.goals;
  },

  /**
   * Retrieves overall streak and performance statistics.
   */
  async getRoutineStats(): Promise<RoutineStats> {
    const response = await api.get<any>('/routines/stats');
    const raw = response.data?.data || response.data;
    return {
      currentStreak: raw?.currentStreak || 0,
      maxStreak: raw?.maxStreak ?? raw?.longestStreak ?? 0,
      avgScore: raw?.avgScore || 0,
      totalDays: raw?.totalDays || 0,
      last7DaysScores: raw?.last7DaysScores || [],
    };
  },

  /**
   * Retrieves paginated routine history with full day details.
   */
  async getRoutineHistory(page: number = 1, limit: number = 35): Promise<RoutineData[]> {
    const response = await api.get<{ data: RoutineData[]; pagination?: any }>(
      `/routines?page=${page}&limit=${limit}`
    );
    return response.data?.data || [];
  },
};
