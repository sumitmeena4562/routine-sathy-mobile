import React from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, ProgressBar } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';

interface GoalProgressCardProps {
  title: string;
  valueLabel: string;
  targetLabel: string;
  pts: number;
  maxPts: number;
  progress: number;
  iconName: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  iconBg: string;
  barColor: string;
  canDecrement: boolean;
  onDecrement: () => void;
  decrementLabel: string;
  actions: {
    label: string;
    accessibilityLabel: string;
    onPress: () => void;
  }[];
}

export const GoalProgressCard: React.FC<GoalProgressCardProps> = ({
  title,
  valueLabel,
  targetLabel,
  pts,
  maxPts,
  progress,
  iconName,
  iconColor,
  iconBg,
  barColor,
  canDecrement,
  onDecrement,
  decrementLabel,
  actions,
}) => {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const isSmallPhone = width < 360;
  const iconSize = isSmallPhone ? 40 : 44;

  const clamped = Math.min(Math.max(progress, 0), 1);
  const isDone = clamped >= 1;
  const isMid = !isDone && clamped >= 0.5;
  const badgeVariant = isDone ? 'success' : isMid ? 'warning' : 'error';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.xl,
          padding: isSmallPhone ? 14 : theme.spacing.md,
        },
      ]}>
      <View style={[styles.topRow, { gap: isSmallPhone ? 10 : 12 }]}>
        <View
          style={[
            styles.iconTile,
            { backgroundColor: iconBg, width: iconSize, height: iconSize },
          ]}>
          <Ionicons name={iconName} size={isSmallPhone ? 18 : 20} color={iconColor} />
        </View>

        <View style={styles.titleCol}>
          <Text
            style={[styles.title, { color: theme.colors.text }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}>
            {title}
            <Text style={[styles.valueText, { color: theme.colors.text }]}>
              {'  '}
              {valueLabel}
            </Text>
          </Text>
          <Text style={[styles.targetText, { color: theme.colors.textSecondary }]} numberOfLines={1}>
            {targetLabel}
          </Text>
        </View>

        <Badge
          label={isDone ? 'Done ✓' : `${pts}/${maxPts} pts`}
          variant={badgeVariant}
          size="sm"
        />
      </View>

      {/* Shared Animated ProgressBar */}
      <View style={styles.progressWrap}>
        <ProgressBar
          progress={clamped}
          height={8}
          color={barColor}
          trackColor={theme.colors.surfaceAlt}
        />
      </View>

      {/* Action Buttons Row */}
      <View style={[styles.actionsRow, { gap: isSmallPhone ? 6 : 8 }]}>
        <Pressable
          onPress={onDecrement}
          disabled={!canDecrement}
          accessibilityRole="button"
          accessibilityLabel={decrementLabel}
          style={({ pressed }) => [
            styles.ghostBtn,
            {
              width: isSmallPhone ? 44 : 52,
              backgroundColor: theme.colors.surfaceAlt,
              borderColor: theme.colors.border,
              opacity: !canDecrement ? 0.4 : pressed ? 0.7 : 1,
            },
          ]}>
          <Ionicons name="remove" size={18} color={theme.colors.textSecondary} />
        </Pressable>

        {actions.map((action) => (
          <Pressable
            key={action.label}
            onPress={action.onPress}
            accessibilityRole="button"
            accessibilityLabel={action.accessibilityLabel}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: theme.colors.surfaceAlt,
                borderColor: theme.colors.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}>
            <Text
              style={[
                styles.actionBtnText,
                { color: theme.colors.text, fontSize: isSmallPhone ? 13 : 14 },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}>
              {action.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconTile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  titleCol: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 16,
    fontFamily: PrimitiveTokens.font.family.bold,
    fontWeight: '700',
    lineHeight: 22,
    includeFontPadding: false,
  },
  valueText: {
    fontSize: 16,
    fontFamily: PrimitiveTokens.font.family.extrabold,
    fontWeight: '800',
    lineHeight: 22,
    letterSpacing: -0.2,
    includeFontPadding: false,
  },
  targetText: {
    fontSize: 13,
    fontFamily: PrimitiveTokens.font.family.medium,
    fontWeight: '500',
    lineHeight: 18,
    marginTop: 2,
  },
  progressWrap: {
    marginTop: 14,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  ghostBtn: {
    width: 52,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: {
    fontSize: 14,
    fontFamily: PrimitiveTokens.font.family.bold,
    fontWeight: '700',
    lineHeight: 18,
  },
});
