import React from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { ScaledText as Text } from '@/components/ui/Text';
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
  const { width } = useWindowDimensions();
  const isSmallPhone = width < 370;
  const isTablet = width >= 768;

  const ringSize = isTablet ? 136 : isSmallPhone ? 104 : 124;
  const strokeWidth = isTablet ? 11 : isSmallPhone ? 9 : 10;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const scoreFontSize = isTablet ? 40 : isSmallPhone ? 30 : 36;
  const scoreLineHeight = isTablet ? 44 : isSmallPhone ? 34 : 40;

  const progress = Math.min(Math.max(score / 100, 0), 1);
  const strokeDashoffset = circumference * (1 - progress);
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
        style={[
          styles.card,
          {
            borderColor,
            padding: isTablet ? 20 : isSmallPhone ? 14 : 16,
          },
        ]}>
        <View style={[styles.topRow, { gap: isSmallPhone ? 12 : 16 }]}>
          {/* SVG Progress Ring */}
          <View style={[styles.ringWrap, { width: ringSize, height: ringSize }]}>
            <Svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`}>
              <Circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke={trackStroke}
                strokeWidth={strokeWidth}
              />
              <Circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke={activeStroke}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                rotation="-90"
                origin={`${ringSize / 2}, ${ringSize / 2}`}
              />
            </Svg>
            <View style={styles.ringCenter}>
              <Text
                style={[
                  styles.scoreNum,
                  {
                    color: theme.colors.text,
                    fontSize: scoreFontSize,
                    lineHeight: scoreLineHeight,
                  },
                ]}>
                {score}
              </Text>
              <Text style={[styles.scoreDenom, { color: theme.colors.textSecondary }]}>/ 100</Text>
            </View>
          </View>

          {/* Contextual Message */}
          <View style={styles.msgCol}>
            <Text
              style={[
                styles.msgTitle,
                {
                  color: theme.colors.text,
                  fontSize: isTablet ? 16 : 15,
                  lineHeight: isTablet ? 23 : 21,
                },
              ]}>
              {title}
            </Text>
            <Text
              style={[
                styles.msgSub,
                {
                  color: theme.colors.textSecondary,
                  fontSize: isTablet ? 14 : 13,
                  lineHeight: isTablet ? 20 : 18,
                },
              ]}>
              {subtitle}
            </Text>
          </View>
        </View>

        {/* Breakdown Chips */}
        <View style={[styles.chipsRow, { gap: isSmallPhone ? 6 : 8 }]}>
          <View style={[styles.chip, { backgroundColor: chipBg }]}>
            <View style={styles.chipLabelRow}>
              <Ionicons name="sunny" size={12} color={PrimitiveTokens.color.amber[400]} />
              <Text style={[styles.chipLabel, { color: theme.colors.textSecondary }]} numberOfLines={1}>
                Wake
              </Text>
            </View>
            <Text
              style={[styles.chipVal, { color: theme.colors.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}>
              {wakePts}/30
            </Text>
          </View>

          <View style={[styles.chip, { backgroundColor: chipBg }]}>
            <View style={styles.chipLabelRow}>
              <Ionicons name="water" size={12} color={PrimitiveTokens.color.sky[400]} />
              <Text style={[styles.chipLabel, { color: theme.colors.textSecondary }]} numberOfLines={1}>
                Water
              </Text>
            </View>
            <Text
              style={[styles.chipVal, { color: theme.colors.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}>
              {waterPts}/30
            </Text>
          </View>

          <View style={[styles.chip, { backgroundColor: chipBg }]}>
            <View style={styles.chipLabelRow}>
              <Ionicons name="book" size={12} color={activeStroke} />
              <Text style={[styles.chipLabel, { color: theme.colors.textSecondary }]} numberOfLines={1}>
                Study
              </Text>
            </View>
            <Text
              style={[styles.chipVal, { color: theme.colors.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}>
              {studyPts}/40
            </Text>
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
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ringWrap: {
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
    fontFamily: PrimitiveTokens.font.family.extrabold,
    letterSpacing: -0.8,
    includeFontPadding: false,
  },
  scoreDenom: {
    fontSize: 12,
    fontFamily: PrimitiveTokens.font.family.semibold,
    lineHeight: 16,
    marginTop: 1,
    includeFontPadding: false,
  },
  msgCol: {
    flex: 1,
    minWidth: 0,
  },
  msgTitle: {
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  msgSub: {
    fontFamily: PrimitiveTokens.font.family.medium,
    marginTop: 4,
  },
  chipsRow: {
    flexDirection: 'row',
    marginTop: 14,
  },
  chip: {
    flex: 1,
    minWidth: 0,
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
    fontFamily: PrimitiveTokens.font.family.semibold,
    lineHeight: 16,
  },
  chipVal: {
    fontSize: 14,
    fontFamily: PrimitiveTokens.font.family.extrabold,
    lineHeight: 18,
    marginTop: 2,
  },
});
