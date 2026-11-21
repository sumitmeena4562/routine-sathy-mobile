// scripts/mocks/routine.mjs
export const routineCalls = [];

export const routineService = {
  async saveRoutine(input, options) {
    routineCalls.push({
      input,
      options,
      timestamp: Date.now(),
    });
    return {
      _id: 'mock_routine_' + Date.now(),
      date: input.date,
      wakeUpTime: input.wakeUpTime,
      waterIntake: input.waterIntake,
      studyHours: input.studyHours,
      activities: input.activities || [],
      score: 100,
    };
  },
  _getCalls() {
    return routineCalls;
  },
  _clearCalls() {
    routineCalls.length = 0;
  },
};
