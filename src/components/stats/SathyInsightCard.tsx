import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Card } from '@/components/ui';
import { ScaledText as Text } from '@/components/ui/Text';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';

export interface SathyInsightCardProps {
  periodTag: string;
  message: string;
}

export function SathyInsightCard({ periodTag, message }: SathyInsightCardProps) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const isSmallPhone = width < 360;
  const isTablet = width >= 768;

  const avatarBg = theme.isDark
    ? 'rgba(91, 219, 139, 0.15)'
    : 'rgba(30, 158, 90, 0.12)';
  const iconColor = theme.isDark
    ? PrimitiveTokens.color.fern[300]
    : PrimitiveTokens.color.forest[600];
  const eyebrowColor = theme.isDark
    ? PrimitiveTokens.color.fern[300]
    : PrimitiveTokens.color.forest[600];
  const borderColor = theme.isDark
    ? 'rgba(91, 219, 139, 0.22)'
    : PrimitiveTokens.color.fern[200];

  return (
    <Card
      shadow="none"
      padding={isTablet ? 20 : isSmallPhone ? 14 : PrimitiveTokens.space[4]}
      radius={20}
      style={[
        styles.card,
        {
          borderColor,
        },
      ]}>
      <View
        style={styles.row}
        accessible={true}
        accessibilityRole="text"
        accessibilityLabel={`Sathy noticed for ${periodTag}: ${message}`}>
        <View
          style={[
            styles.avatarCircle,
            {
              backgroundColor: avatarBg,
              width: isSmallPhone ? 40 : 44,
              height: isSmallPhone ? 40 : 44,
              borderRadius: 14,
            },
          ]}>
          <Ionicons name="sparkles" size={isSmallPhone ? 18 : 20} color={iconColor} />
        </View>

        <View style={styles.contentCol}>
          <View style={styles.eyebrowRow}>
            <Text style={[styles.eyebrow, { color: eyebrowColor }]}>SATHY NOTICED</Text>
            <View style={[styles.periodPill, { backgroundColor: theme.colors.surfaceAlt }]}>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.15}
                style={[styles.periodTag, { color: theme.colors.textSecondary }]}>
                {periodTag}
              </Text>
            </View>
          </View>
          <Text style={[styles.messageText, { color: theme.colors.text }]}>
            {message}
          </Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    gap: PrimitiveTokens.space[3],
    alignItems: 'flex-start',
  },
  avatarCircle: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  contentCol: {
    flex: 1,
    minWidth: 0,
  },
  eyebrowRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: PrimitiveTokens.space[2],
    marginBottom: PrimitiveTokens.space[1],
  },
  eyebrow: {
    fontSize: 11,
    fontFamily: PrimitiveTokens.font.family.bold,
    letterSpacing: 0.9,
  },
  periodPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: PrimitiveTokens.radius.full,
    flexShrink: 1,
  },
  periodTag: {
    fontSize: 10,
    fontFamily: PrimitiveTokens.font.family.bold,
    letterSpacing: 0.4,
  },
  messageText: {
    fontSize: 13.5,
    fontFamily: PrimitiveTokens.font.family.regular,
    lineHeight: 20,
  },
});
