import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';

interface HeroScoreCardProps {
  score: number;
  wakePts: number;
  waterPts: number;
  studyPts: number;
  wakeMissed: boolean;
  isScorePerfect: boolean;
  onReplayCelebration: () => void;
}

const RING_SIZE = 128;
const STROKE_WIDTH = 11;
const RADIUS = (RING_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function getHeroMessage(score: number, wakeMissed: boolean): { title: string; subtitle: string } {
  if (score >= 100) {
    return {
      title: 'Perfect day!',
      subtitle: 'All 3 daily goals completed — 100/100.',
    };
  }
  const remaining = Math.max(0, 100 - score);
  if (wakeMissed) {
    return {
      title: 'Missed wake-up, but the rest of the day is yours.',
      subtitle: `${remaining} points still up for grabs today.`,
    };
  }
  if (score >= 70) {
    return {
      title: 'Strong momentum today!',
      subtitle: `Just ${remaining} points left for a full 100.`,
    };
  }
  if (score > 0) {
    return {
      title: 'Good start — one step at a time.',
      subtitle: `${remaining} points still up for grabs today.`,
    };
  }
  return {
    title: 'A fresh day starts now.',
    subtitle: 'Tap any goal below to build your score.',
  };
}

export const HeroScoreCard: React.FC<HeroScoreCardProps> = ({
  score,
  wakePts,
  waterPts,
  studyPts,
  wakeMissed,
  isScorePerfect,
  onReplayCelebration,
}) => {
  const theme = useTheme();
  const progress = Math.min(Math.max(score / 100, 0), 1);
  const strokeDashoffset = CIRCUMFERENCE * (1 - progress);
  const { title, subtitle } = getHeroMessage(score, wakeMissed);

  const gradientColors: [string, string] = theme.isDark
    ? [PrimitiveTokens.color.forest.heroStart, PrimitiveTokens.color.forest.card]
    : [PrimitiveTokens.color.fern[50], PrimitiveTokens.color.neutral[0]];

  const borderColor = isScorePerfect
    ? theme.isDark
      ? PrimitiveTokens.color.amber[400]
      : PrimitiveTokens.color.amber[500]
    : theme.isDark
      ? PrimitiveTokens.color.forest.heroBorder
      : theme.colors.border;

  const trackStroke = theme.isDark
    ? PrimitiveTokens.color.forest.line
    : PrimitiveTokens.color.neutral[300];
  const activeStroke = isScorePerfect
    ? PrimitiveTokens.color.amber[400]
    : theme.colors.success;

  const chipBg = theme.isDark ? 'rgba(255, 255, 255, 0.06)' : theme.colors.surfaceAlt;

  return (
    <Pressable
      onPress={onReplayCelebration}
      accessibilityRole={isScorePerfect ? 'button' : undefined}
      accessibilityLabel={
        isScorePerfect
          ? "Today's score: 100 out of 100. Tap to replay celebration."
          : `Today's score: ${score} out of 100.`
      }>
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.card, { borderColor }]}>
        <View style={styles.topRow}>
          {/* SVG Progress Ring */}
          <View style={styles.ringWrap}>
            <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
              <Circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RADIUS}
                fill="none"
                stroke={trackStroke}
                strokeWidth={STROKE_WIDTH}
              />
              <Circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RADIUS}
                fill="none"
                stroke={activeStroke}
                strokeWidth={STROKE_WIDTH}
                strokeLinecap="round"
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={strokeDashoffset}
                rotation="-90"
                origin={`${RING_SIZE / 2}, ${RING_SIZE / 2}`}
              />
            </Svg>
            <View style={styles.ringCenter}>
              <Text style={[styles.scoreNum, { color: theme.colors.text }]}>{score}</Text>
              <Text style={[styles.scoreDenom, { color: theme.colors.textSecondary }]}>/ 100</Text>
            </View>
          </View>

          {/* Contextual Message */}
          <View style={styles.msgCol}>
            <Text style={[styles.msgTitle, { color: theme.colors.text }]}>{title}</Text>
            <Text style={[styles.msgSub, { color: theme.colors.textSecondary }]}>{subtitle}</Text>
          </View>
        </View>

        {/* Breakdown Chips */}
        <View style={styles.chipsRow}>
          <View style={[styles.chip, { backgroundColor: chipBg }]}>
            <View style={styles.chipLabelRow}>
              <Ionicons name="sunny" size={12} color={PrimitiveTokens.color.amber[400]} />
              <Text style={[styles.chipLabel, { color: theme.colors.textSecondary }]}>Wake</Text>
            </View>
            <Text style={[styles.chipVal, { color: theme.colors.text }]}>{wakePts}/30</Text>
          </View>

          <View style={[styles.chip, { backgroundColor: chipBg }]}>
            <View style={styles.chipLabelRow}>
              <Ionicons name="water" size={12} color={PrimitiveTokens.color.sky[400]} />
              <Text style={[styles.chipLabel, { color: theme.colors.textSecondary }]}>Water</Text>
            </View>
            <Text style={[styles.chipVal, { color: theme.colors.text }]}>{waterPts}/30</Text>
          </View>

          <View style={[styles.chip, { backgroundColor: chipBg }]}>
            <View style={styles.chipLabelRow}>
              <Ionicons name="book" size={12} color={activeStroke} />
              <Text style={[styles.chipLabel, { color: theme.colors.textSecondary }]}>Study</Text>
            </View>
            <Text style={[styles.chipVal, { color: theme.colors.text }]}>{studyPts}/40</Text>
          </View>
        </View>
      </LinearGradient>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  ringWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreNum: {
    fontSize: 38,
    fontWeight: '800',
    lineHeight: 40,
    letterSpacing: -0.8,
  },
  scoreDenom: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  msgCol: {
    flex: 1,
    minWidth: 0,
  },
  msgTitle: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 21,
  },
  msgSub: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 5,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  chip: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  chipLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  chipLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  chipVal: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 2,
  },
});
