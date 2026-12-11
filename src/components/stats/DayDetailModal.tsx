import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { Button, IconButton } from '@/components/ui';
import { ScaledText as Text } from '@/components/ui/Text';
import { useTheme } from '@/hooks/use-theme';
import {
  PrimitiveTokens,
  SemanticDarkTokens,
  SemanticLightTokens,
} from '@/theme/tokens.generated';

export interface DayDetailData {
  dayName: string;
  dateStr: string;
  score: number;
  wakeUpTime?: string | null;
  wakePts: number;
  waterIntake: number;
  waterPts: number;
  studyHours: number;
  studyPts: number;
}

export interface DayDetailModalProps {
  visible: boolean;
  onClose: () => void;
  data: DayDetailData | null;
}

export function DayDetailModal({ visible, onClose, data }: DayDetailModalProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const availableWidth = Math.max(260, width - insets.left - insets.right);
  const isSmallPhone = availableWidth < 360;
  const isTablet = availableWidth >= 768;

  if (!data) return null;

  const isPerfect = data.score >= 100;
  const isStreakDay = data.score >= 60;
  const scoreBadge = isPerfect
    ? {
        label: 'Perfect day',
        color: theme.isDark ? PrimitiveTokens.color.amber[400] : PrimitiveTokens.color.amber[700],
        bg: theme.isDark ? 'rgba(251, 191, 36, 0.16)' : PrimitiveTokens.color.amber[100],
      }
    : isStreakDay
      ? {
          label: 'Streak day',
          color: theme.colors.success,
          bg: theme.isDark ? 'rgba(91, 219, 139, 0.14)' : PrimitiveTokens.color.fern[100],
        }
      : data.score > 0
        ? {
            label: 'Logged',
            color: theme.colors.textSecondary,
            bg: theme.colors.surfaceAlt,
          }
        : {
            label: 'No entry',
            color: theme.colors.textMuted,
            bg: theme.colors.surfaceAlt,
          };

  const tileTokens = theme.isDark ? SemanticDarkTokens.color.bg : SemanticLightTokens.color.bg;
  const rows = [
    {
      key: 'wake',
      label: 'Wake-up',
      icon: 'sunny' as const,
      iconColor: theme.isDark ? PrimitiveTokens.color.amber[400] : PrimitiveTokens.color.amber[700],
      tileBg: tileTokens.tileAmber,
      value: data.wakeUpTime || 'Not logged',
      pts: `${data.wakePts}/30 pts`,
    },
    {
      key: 'water',
      label: 'Water',
      icon: 'water' as const,
      iconColor: theme.isDark ? PrimitiveTokens.color.sky[400] : PrimitiveTokens.color.sky[600],
      tileBg: tileTokens.tileSky,
      value: `${data.waterIntake.toFixed(1)} L`,
      pts: `${data.waterPts}/30 pts`,
    },
    {
      key: 'study',
      label: 'Study & Focus',
      icon: 'book' as const,
      iconColor: theme.isDark ? PrimitiveTokens.color.indigo[400] : PrimitiveTokens.color.indigo[600],
      tileBg: tileTokens.tileIndigo,
      value: `${data.studyHours.toFixed(1)} h`,
      pts: `${data.studyPts}/40 pts`,
    },
  ];

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="slide"
      onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          style={styles.dismissOverlay}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close day details backdrop"
        />

        <View
          style={[
            styles.sheetContainer,
            {
              backgroundColor: theme.colors.background,
              borderColor: theme.colors.border,
              maxWidth: isTablet ? 480 : 440,
              maxHeight: Math.round(height * 0.9),
              borderLeftWidth: isTablet || availableWidth > 440 ? 1 : 0,
              borderRightWidth: isTablet || availableWidth > 440 ? 1 : 0,
              paddingBottom: Math.max(insets.bottom + 12, PrimitiveTokens.space[5]),
              paddingLeft: Math.max(insets.left, isSmallPhone ? PrimitiveTokens.space[4] : PrimitiveTokens.space[5]),
              paddingRight: Math.max(insets.right, isSmallPhone ? PrimitiveTokens.space[4] : PrimitiveTokens.space[5]),
            },
          ]}>
          {/* Drag Handle */}
          <View style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: theme.colors.border }]} />
          </View>

          <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
            {/* Header Row (Matches WakePickerModal) */}
            <View style={styles.sheetHeader}>
              <IconButton
                onPress={onClose}
                variant="outline"
                size="md"
                shape="circle"
                haptic={false}
                style={{
                  width: 44,
                  height: 44,
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                }}
                accessibilityLabel="Close day details"
                icon={<Ionicons name="close" size={18} color={theme.colors.text} />}
              />

              <View style={styles.headerCenter}>
                <Text style={[styles.sheetTitle, { color: theme.colors.text }]} numberOfLines={1}>
                  Daily breakdown
                </Text>
                <Text style={[styles.sheetEyebrow, { color: theme.colors.textMuted }]}>
                  {data.dateStr.toUpperCase()}
                </Text>
              </View>

              <View style={styles.headerSpacer} />
            </View>

            {/* Score Hero Row */}
            <View style={styles.scoreRow}>
              <Text style={[styles.bigScore, styles.tabular, { color: theme.colors.text }]}>
                {data.score}
                <Text style={[styles.scoreMax, { color: theme.colors.textMuted }]}> / 100</Text>
              </Text>
              <View style={[styles.statusBadge, { backgroundColor: scoreBadge.bg }]}>
                <Text style={[styles.statusBadgeText, { color: scoreBadge.color }]}>
                  {scoreBadge.label}
                </Text>
              </View>
            </View>

            {/* Breakdown Surface Card */}
            <View
              style={[
                styles.breakdownCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}>
              {rows.map((row, idx) => {
                const isLast = idx === rows.length - 1;
                return (
                  <View
                    key={row.key}
                    style={[
                      styles.detailRow,
                      !isLast && {
                        borderBottomWidth: 1,
                        borderBottomColor: theme.colors.borderSubtle,
                      },
                    ]}>
                    <View style={styles.metricLabelRow}>
                      <View style={[styles.iconTile, { backgroundColor: row.tileBg }]}>
                        <Ionicons name={row.icon} size={18} color={row.iconColor} />
                      </View>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.85}
                        style={[styles.metricLabel, { color: theme.colors.text }]}>
                        {row.label}
                      </Text>
                    </View>

                    <View style={styles.metricRightCol}>
                      <Text style={[styles.metricValue, styles.tabular, { color: theme.colors.text }]}>
                        {row.value}
                      </Text>
                      <Text style={[styles.metricPts, styles.tabular, { color: theme.colors.textMuted }]}>
                        {row.pts}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>

            <Button
              title="Close"
              onPress={onClose}
              variant="primary"
              size="lg"
              fullWidth
              haptic={false}
              style={styles.closeBtn}
              accessibilityLabel="Close day details"
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    justifyContent: 'flex-end',
  },
  dismissOverlay: {
    flex: 1,
  },
  sheetContainer: {
    width: '100%',
    alignSelf: 'center',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 44,
    marginBottom: PrimitiveTokens.space[3],
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSpacer: {
    width: 44,
  },
  sheetTitle: {
    fontSize: 17,
    fontFamily: PrimitiveTokens.font.family.bold,
    lineHeight: 22,
  },
  sheetEyebrow: {
    fontSize: 11.5,
    fontFamily: PrimitiveTokens.font.family.semibold,
    letterSpacing: 0.7,
    marginTop: 2,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: PrimitiveTokens.space[3],
    paddingHorizontal: PrimitiveTokens.space[1],
  },
  bigScore: {
    fontSize: 34,
    fontFamily: PrimitiveTokens.font.family.extrabold,
    letterSpacing: -1,
  },
  scoreMax: {
    fontSize: 15,
    fontFamily: PrimitiveTokens.font.family.semibold,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: PrimitiveTokens.radius.full,
  },
  statusBadgeText: {
    fontSize: 12,
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  breakdownCard: {
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: PrimitiveTokens.space[4],
    overflow: 'hidden',
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: PrimitiveTokens.space[3],
    paddingHorizontal: PrimitiveTokens.space[4],
    gap: PrimitiveTokens.space[3],
  },
  metricLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[3],
    flex: 1,
    minWidth: 0,
  },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricLabel: {
    fontSize: 14.5,
    fontFamily: PrimitiveTokens.font.family.semibold,
  },
  metricRightCol: {
    alignItems: 'flex-end',
  },
  metricValue: {
    fontSize: 14.5,
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  metricPts: {
    fontSize: 11.5,
    fontFamily: PrimitiveTokens.font.family.medium,
    marginTop: 1,
  },
  closeBtn: {
    marginTop: PrimitiveTokens.space[1],
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
