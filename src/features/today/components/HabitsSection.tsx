import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ScaledText as Text } from '@/components/ui/Text';
import { Ionicons } from '@expo/vector-icons';
import { HabitCheckControl } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens, TypographyScale } from '@/theme/tokens.generated';
import { cleanHabitName, getHabitBrandMeta } from '@/constants/habits';
import { useRouter } from 'expo-router';

export interface HabitsSectionProps {
  theme: ReturnType<typeof useTheme>;
  sortedActivities: {
    activityId: string;
    name: string;
    value: string | number | boolean;
  }[];
  totalHabits: number;
  completedHabits: number;
  handleToggleHabit: (id: string, val: boolean) => void;
}

export function HabitsSection({
  theme,
  sortedActivities,
  totalHabits,
  completedHabits,
  handleToggleHabit,
}: HabitsSectionProps) {
  const router = useRouter();

  return (
    <>
      <View style={styles.sectionHeadingRow}>
        <View style={styles.habitsHeadingLeft}>
          <Text style={[styles.sectionHeading, { color: theme.colors.textSecondary }]}>
            HABITS (BONUS)
          </Text>
          <Pressable
            onPress={() => router.push('/add-routine')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Manage Habits"
            style={({ pressed }) => [
              styles.manageHabitsPill,
              {
                backgroundColor: theme.colors.surfaceAlt,
                borderColor: theme.colors.borderSubtle,
              },
              pressed && { opacity: 0.7 },
            ]}>
            <Ionicons name="create-outline" size={11} color={theme.colors.textSecondary} />
            <Text style={[styles.manageHabitsText, { color: theme.colors.textSecondary }]}>
              Manage
            </Text>
          </Pressable>
        </View>
        <Text
          style={[
            styles.sectionCountText,
            {
              color: completedHabits > 0 ? theme.colors.success : theme.colors.textMuted,
            },
          ]}>
          {completedHabits} of {totalHabits} completed
        </Text>
      </View>

      <View
        style={[
          styles.habitsGroupCard,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
          },
        ]}>
        {sortedActivities.length > 0 ? (
          sortedActivities.map((act, index) => {
            const isDone = Boolean(act.value);
            const isLast = index === sortedActivities.length - 1;
            const displayName = cleanHabitName(act.name);
            const meta = getHabitBrandMeta(act.name, theme.isDark);

            return (
              <React.Fragment key={act.activityId}>
                <Pressable
                  onPress={() => handleToggleHabit(act.activityId, isDone)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isDone }}
                  accessibilityLabel={`${displayName}, ${isDone ? 'completed' : 'incomplete'}`}
                  style={({ pressed }) => [
                    styles.habitRow,
                    pressed && { opacity: 0.75 },
                  ]}>
                  <View style={styles.habitLeft}>
                    <View
                      style={[
                        styles.habitIconCircle,
                        { backgroundColor: meta.tileBg },
                      ]}>
                      <Ionicons name={meta.icon} size={18} color={meta.iconColor} />
                    </View>

                    <Text
                      style={[
                        styles.habitName,
                        {
                          color: isDone ? theme.colors.textSecondary : theme.colors.text,
                          textDecorationLine: isDone ? 'line-through' : 'none',
                        },
                      ]}
                      numberOfLines={1}>
                      {displayName}
                    </Text>
                  </View>

                  <View pointerEvents="none">
                    <HabitCheckControl
                      completed={isDone}
                      onToggle={() => {}}
                      size={32}
                    />
                  </View>
                </Pressable>

                {!isLast && (
                  <View
                    style={[
                      styles.divider,
                      { backgroundColor: theme.colors.borderSubtle },
                    ]}
                  />
                )}
              </React.Fragment>
            );
          })
        ) : (
          <View style={styles.noHabitsBox}>
            <Text style={[styles.noHabitsText, { color: theme.colors.textSecondary }]}>
              No habits planned for today. Tap Manage to customize.
            </Text>
          </View>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: PrimitiveTokens.space[5],
    marginBottom: PrimitiveTokens.space['2_5'],
    paddingHorizontal: PrimitiveTokens.space[1],
  },
  habitsHeadingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[2],
  },
  sectionHeading: {
    fontSize: 12,
    fontFamily: PrimitiveTokens.font.family.bold,
    lineHeight: 16,
    letterSpacing: 1.0,
  },
  manageHabitsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: PrimitiveTokens.space[2],
    paddingVertical: 3,
    borderRadius: PrimitiveTokens.radius.full,
    borderWidth: 1,
  },
  manageHabitsText: {
    fontSize: 11,
    fontWeight: '600',
  },
  sectionCountText: {
    fontSize: 13,
    fontFamily: PrimitiveTokens.font.family.semibold,
    lineHeight: 18,
  },
  habitsGroupCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: PrimitiveTokens.space[4],
    paddingVertical: PrimitiveTokens.space[1],
  },
  habitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 64,
    paddingVertical: PrimitiveTokens.space[2],
    gap: PrimitiveTokens.space[3],
  },
  habitLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[3],
  },
  habitIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  habitName: {
    fontSize: 16,
    fontFamily: PrimitiveTokens.font.family.semibold,
    lineHeight: 22,
    includeFontPadding: false,
  },
  divider: {
    height: 1,
  },
  noHabitsBox: {
    paddingVertical: PrimitiveTokens.space[5],
    alignItems: 'center',
  },
  noHabitsText: {
    fontSize: TypographyScale.bodySm.fontSize,
    textAlign: 'center',
  },
});
