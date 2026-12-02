import React, { useCallback, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';
import {
  Badge,
  Button,
  HStack,
  IconButton,
  ProgressBar,
  ScaledText as Text,
  TimeWheelColumn,
} from '@/components/ui';
import {
  formatTime12hr as formatWakeTimeDisplay,
  parseMinutesFromHHMM,
  toHHMM,
} from '@/utils/dateTime';

export interface WakePickerModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (wakeUpTime: string) => void;
  onReset?: () => void;
  currentWakeUpTime?: string | null;
  targetWakeUp?: string;
}

const ITEM_HEIGHT = 40;
const VISIBLE_ROWS = 3;
const HOURS_12 = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const PERIODS = ['AM', 'PM'];

function getInitialPickerMinutes(
  currentWakeUpTime?: string | null,
  targetWakeUp: string = '06:00'
): number {
  if (currentWakeUpTime) return parseMinutesFromHHMM(currentWakeUpTime);
  const now = new Date();
  if (now.getHours() < 10) {
    return now.getHours() * 60 + now.getMinutes();
  }
  return parseMinutesFromHHMM(targetWakeUp);
}

export function WakePickerModal({
  visible,
  onClose,
  onSave,
  onReset,
  currentWakeUpTime,
  targetWakeUp = '06:00',
}: WakePickerModalProps) {
  if (!visible) return null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <WakePickerModalContent
        onClose={onClose}
        onSave={onSave}
        onReset={onReset}
        currentWakeUpTime={currentWakeUpTime}
        targetWakeUp={targetWakeUp}
      />
    </Modal>
  );
}

function WakePickerModalContent({
  onClose,
  onSave,
  onReset,
  currentWakeUpTime,
  targetWakeUp = '06:00',
}: Omit<WakePickerModalProps, 'visible'>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  const availableWidth = Math.max(260, screenWidth - insets.left - insets.right);
  const isSmallPhone = availableWidth < 360;
  const isLargePhone = availableWidth >= 430 && availableWidth < 768;
  const isTablet = availableWidth >= 768;

  const sheetMaxWidth = isTablet ? 520 : isLargePhone ? 460 : 440;
  const hourMinWidth = isSmallPhone ? 60 : isTablet ? 90 : 78;
  const periodWidth = isSmallPhone ? 52 : isTablet ? 76 : 68;

  const [totalMinutes, setTotalMinutes] = useState<number>(() =>
    getInitialPickerMinutes(currentWakeUpTime, targetWakeUp)
  );

  const hour12 = Math.floor(totalMinutes / 60) % 12 || 12;
  const minuteVal = totalMinutes % 60;
  const periodVal = totalMinutes >= 720 ? 'PM' : 'AM';

  const setTimeParts = useCallback((h12: number, min: number, period: 'AM' | 'PM') => {
    const h24 = (h12 % 12) + (period === 'PM' ? 12 : 0);
    setTotalMinutes(h24 * 60 + min);
  }, []);

  const adjustMinutes = useCallback((delta: number) => {
    setTotalMinutes((prev) => Math.max(0, Math.min(1439, prev + delta)));
  }, []);

  const time24h = useMemo(() => toHHMM(totalMinutes), [totalMinutes]);
  const formatted12h = useMemo(() => formatWakeTimeDisplay(time24h), [time24h]);
  const targetMinutes = useMemo(() => parseMinutesFromHHMM(targetWakeUp), [targetWakeUp]);
  const diffMinutes = totalMinutes - targetMinutes;

  const previewWakePoints = useMemo(() => {
    const limitWakeMinutes = targetMinutes + 240;
    if (totalMinutes <= targetMinutes) return 30;
    if (totalMinutes < limitWakeMinutes) {
      const penalty = ((totalMinutes - targetMinutes) / 240) * 30;
      return Math.round(Math.max(0, 30 - penalty));
    }
    return 0;
  }, [totalMinutes, targetMinutes]);

  const statusText = useMemo(() => {
    if (diffMinutes <= 0) {
      return diffMinutes === 0
        ? 'On time · full 30 pts'
        : `${Math.abs(diffMinutes)}m early · full 30 pts`;
    }
    const h = Math.floor(diffMinutes / 60);
    const m = diffMinutes % 60;
    if (h > 0 && m > 0) return `${h}h ${m}m after goal`;
    if (h > 0) return `${h}h after goal`;
    return `${m}m after goal`;
  }, [diffMinutes]);

  const isDark = theme.isDark;
  const isOnTime = previewWakePoints >= 30;
  const accentColor = isDark ? PrimitiveTokens.color.fern.accent : PrimitiveTokens.color.forest[600];
  const heroBorder = isDark ? PrimitiveTokens.color.forest.heroBorder : theme.colors.border;
  const heroGradient: [string, string] = isDark
    ? [PrimitiveTokens.color.forest.heroStart, PrimitiveTokens.color.forest.card]
    : [PrimitiveTokens.color.fern[50], theme.colors.surface];
  const lineColor = theme.colors.border;
  const scoreAccent = isOnTime
    ? accentColor
    : previewWakePoints > 0
      ? isDark
        ? PrimitiveTokens.color.amber[400]
        : PrimitiveTokens.color.amber[600]
      : theme.colors.error;

  return (
    <View style={styles.overlay}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View
        style={[
          styles.sheet,
          {
            maxWidth: sheetMaxWidth,
            maxHeight: screenHeight * 0.9,
            backgroundColor: theme.colors.background,
            borderColor: lineColor,
            paddingLeft: Math.max(insets.left, isSmallPhone ? 12 : 16),
            paddingRight: Math.max(insets.right, isSmallPhone ? 12 : 16),
            paddingBottom: Math.max(insets.bottom, 16),
          },
        ]}>
        {/* Handle */}
        <View style={styles.handleWrap}>
          <View style={[styles.handle, { backgroundColor: lineColor }]} />
        </View>

        {/* Header (matches Set Alarm header) */}
        <HStack justify="space-between" align="center" style={styles.header}>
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
              borderColor: lineColor,
            }}
            accessibilityLabel="Close wake-up picker"
            icon={<Ionicons name="close" size={20} color={theme.colors.text} />}
          />

          <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
            {currentWakeUpTime ? 'Edit Wake-up' : 'Log Wake-up'}
          </Text>

          <View style={styles.headerSpacer} />
        </HStack>

        <ScrollView
          showsVerticalScrollIndicator={false}
          bounces={false}
          keyboardShouldPersistTaps="handled">
        {/* Hero Wheel Card (matches Set Alarm LinearGradient card) */}
        <LinearGradient
          colors={heroGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroCard, { borderColor: heroBorder }]}>
          <HStack justify="space-between" align="center" style={styles.heroTopRow}>
            <Text style={[styles.heroEyebrow, { color: accentColor }]}>WAKE-UP TIME</Text>
            <Badge
              label={`Goal ${formatWakeTimeDisplay(targetWakeUp)}`}
              variant="neutral"
              size="sm"
              style={{ alignSelf: 'center' }}
            />
          </HStack>

          <View style={styles.wheelWrap}>
            <View
              pointerEvents="none"
              style={[
                styles.selectionBand,
                {
                  backgroundColor: isDark
                    ? 'rgba(74, 222, 128, 0.12)'
                    : 'rgba(19, 107, 71, 0.10)',
                  borderColor: heroBorder,
                },
              ]}
            />
            <TimeWheelColumn
              items={HOURS_12}
              selectedIndex={hour12 - 1}
              onSelectIndex={(idx) =>
                setTimeParts(idx + 1, minuteVal, periodVal as 'AM' | 'PM')
              }
              width={hourMinWidth}
              visibleRows={VISIBLE_ROWS}
              itemHeight={ITEM_HEIGHT}
              circular
              mutedColor={theme.colors.textMuted}
              selectedColor={theme.colors.text}
              accessibilityLabel="Hour"
            />
            <Text style={[styles.colon, { color: accentColor }]}>:</Text>
            <TimeWheelColumn
              items={MINUTES_60}
              selectedIndex={minuteVal}
              onSelectIndex={(idx) => setTimeParts(hour12, idx, periodVal as 'AM' | 'PM')}
              width={hourMinWidth}
              visibleRows={VISIBLE_ROWS}
              itemHeight={ITEM_HEIGHT}
              circular
              mutedColor={theme.colors.textMuted}
              selectedColor={theme.colors.text}
              accessibilityLabel="Minute"
            />
            <TimeWheelColumn
              items={PERIODS}
              selectedIndex={periodVal === 'PM' ? 1 : 0}
              onSelectIndex={(idx) =>
                setTimeParts(hour12, minuteVal, idx === 1 ? 'PM' : 'AM')
              }
              width={periodWidth}
              visibleRows={VISIBLE_ROWS}
              itemHeight={ITEM_HEIGHT}
              isPeriod
              mutedColor={theme.colors.textMuted}
              selectedColor={theme.colors.text}
              accessibilityLabel="AM or PM"
            />
          </View>

          {/* Points Summary Footer inside Hero Card */}
          <View style={[styles.summaryBox, { borderTopColor: lineColor }]}>
            <HStack justify="space-between" align="center" gap={8}>
              <Text
                style={[
                  styles.summaryTime,
                  {
                    color: theme.colors.text,
                    fontSize: isSmallPhone ? 12.5 : isTablet ? 14.5 : 13.5,
                  },
                ]}
                numberOfLines={1}>
                {formatted12h}{' '}
                <Text style={[styles.summaryMeta, { color: scoreAccent }]}>
                  ({statusText})
                </Text>
              </Text>
              <Text
                style={[
                  styles.scoreText,
                  {
                    color: scoreAccent,
                    fontSize: isSmallPhone ? 12.5 : isTablet ? 14.5 : 13.5,
                  },
                ]}>
                {previewWakePoints}/30 pts
              </Text>
            </HStack>
            <ProgressBar
              progress={previewWakePoints / 30}
              height={4}
              color={scoreAccent}
              trackColor={isDark ? 'rgba(255, 255, 255, 0.10)' : theme.colors.border}
            />
          </View>
        </LinearGradient>

        {/* Quick Adjust Row */}
        <View style={styles.quickRow}>
          <View style={styles.quickGroup}>
            <Button
              title="-5m"
              onPress={() => adjustMinutes(-5)}
              variant="outline"
              size="sm"
              pill
              haptic={false}
              style={styles.quickBtn}
              textStyle={styles.quickBtnText}
            />
            <Button
              title="+5m"
              onPress={() => adjustMinutes(5)}
              variant="outline"
              size="sm"
              pill
              haptic={false}
              style={styles.quickBtn}
              textStyle={styles.quickBtnText}
            />
          </View>

          <View style={styles.quickGroup}>
            <Button
              title="Goal time"
              onPress={() => setTotalMinutes(targetMinutes)}
              variant="outline"
              size="sm"
              pill
              haptic={false}
              style={styles.quickBtn}
              textStyle={styles.quickBtnText}
            />
            <Button
              title="Just now"
              onPress={() => {
                const now = new Date();
                setTotalMinutes(now.getHours() * 60 + now.getMinutes());
              }}
              variant="secondary"
              size="sm"
              pill
              haptic={false}
              style={styles.quickBtn}
              textStyle={styles.quickBtnText}
            />
          </View>
        </View>

        {/* Footer Actions */}
        <View
          style={[
            styles.footerRow,
            {
              justifyContent:
                currentWakeUpTime && onReset ? 'space-between' : 'center',
            },
          ]}>
          {currentWakeUpTime && onReset && (
            <Button
              title="Remove"
              onPress={() => {
                onReset();
                onClose();
              }}
              variant="ghost"
              size="md"
              pill
              haptic={false}
              style={styles.removeBtn}
              textStyle={{ color: theme.colors.error }}
            />
          )}

          <Button
            title={`Save · ${formatted12h}`}
            onPress={() => {
              onSave(time24h);
              onClose();
            }}
            variant="primary"
            size="md"
            pill
            haptic={false}
            style={[
              styles.saveBtn,
              !(currentWakeUpTime && onReset) && styles.saveBtnCentered,
            ]}
          />
        </View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    width: '100%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  header: {
    minHeight: 52,
    marginBottom: PrimitiveTokens.space[2],
  },
  headerTitle: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 18,
    includeFontPadding: false,
  },
  headerSpacer: {
    width: 44,
  },
  heroCard: {
    borderWidth: 1,
    borderRadius: PrimitiveTokens.radius['2xl'],
    padding: PrimitiveTokens.space[4],
  },
  heroTopRow: {
    marginBottom: PrimitiveTokens.space[2],
  },
  heroEyebrow: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.2,
    includeFontPadding: false,
  },
  wheelWrap: {
    height: ITEM_HEIGHT * VISIBLE_ROWS,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: PrimitiveTokens.space[2],
    marginVertical: PrimitiveTokens.space[1],
    position: 'relative',
  },
  selectionBand: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: ITEM_HEIGHT,
    height: ITEM_HEIGHT,
    borderRadius: PrimitiveTokens.radius.md,
    borderWidth: 1,
  },
  colon: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 28,
    lineHeight: 32,
    marginHorizontal: 2,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  summaryBox: {
    marginTop: PrimitiveTokens.space[3],
    paddingTop: PrimitiveTokens.space[3],
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: PrimitiveTokens.space[2],
  },
  summaryTime: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 13.5,
    flexShrink: 1,
    includeFontPadding: false,
  },
  summaryMeta: {
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  scoreText: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 13.5,
    includeFontPadding: false,
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: PrimitiveTokens.space[3],
  },
  quickGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quickBtn: {
    height: 34,
    paddingHorizontal: 13,
  },
  quickBtnText: {
    fontSize: 12.5,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[3],
    marginTop: PrimitiveTokens.space[4],
  },
  removeBtn: {
    paddingHorizontal: PrimitiveTokens.space[3],
  },
  saveBtn: {
    flex: 1,
  },
  saveBtnCentered: {
    maxWidth: 260,
  },
});
