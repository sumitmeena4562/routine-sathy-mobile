import React, { useCallback, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';
import {
  Button,
  HStack,
  IconButton,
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

const ITEM_HEIGHT = 44;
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
  const isTablet = availableWidth >= 768;

  const sheetMaxWidth = isTablet ? 480 : 440;
  const horizontalPad = isSmallPhone ? 16 : 20;
  const hourMinWidth = isSmallPhone ? 64 : isTablet ? 88 : 76;
  const periodWidth = isSmallPhone ? 56 : isTablet ? 74 : 66;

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

  const statusLabel = useMemo(() => {
    if (diffMinutes <= 0) {
      return diffMinutes === 0
        ? `On time · ${previewWakePoints} pts`
        : `${Math.abs(diffMinutes)}m early · ${previewWakePoints} pts`;
    }
    const h = Math.floor(diffMinutes / 60);
    const m = diffMinutes % 60;
    const lateStr =
      h > 0 && m > 0 ? `${h}h ${m}m` : h > 0 ? `${h}h` : `${m}m`;
    return `${lateStr} late · ${previewWakePoints} pts`;
  }, [diffMinutes, previewWakePoints]);

  const isDark = theme.isDark;
  const isOnTime = previewWakePoints >= 30;
  const statusColor = isOnTime
    ? theme.colors.success
    : previewWakePoints > 0
      ? isDark
        ? PrimitiveTokens.color.amber[400]
        : PrimitiveTokens.color.amber[600]
      : theme.colors.error;

  const quickActions = [
    { label: '-5m', onPress: () => adjustMinutes(-5) },
    { label: '+5m', onPress: () => adjustMinutes(5) },
    { label: 'Goal', onPress: () => setTotalMinutes(targetMinutes) },
    {
      label: 'Now',
      onPress: () => {
        const now = new Date();
        setTotalMinutes(now.getHours() * 60 + now.getMinutes());
      },
    },
  ];

  return (
    <View style={styles.overlay}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View
        style={[
          styles.sheet,
          {
            maxWidth: sheetMaxWidth,
            maxHeight: screenHeight * 0.88,
            backgroundColor: theme.colors.background,
            borderColor: theme.colors.border,
            paddingHorizontal: horizontalPad,
            paddingBottom: Math.max(insets.bottom + 8, 20),
          },
        ]}>
        {/* Drag Handle */}
        <View style={styles.handleWrap}>
          <View style={[styles.handle, { backgroundColor: theme.colors.border }]} />
        </View>

        {/* Clean Header */}
        <View style={styles.header}>
          <IconButton
            onPress={onClose}
            variant="outline"
            size="md"
            shape="circle"
            haptic={false}
            style={{
              width: 40,
              height: 40,
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            }}
            accessibilityLabel="Close wake-up picker"
            icon={<Ionicons name="close" size={18} color={theme.colors.text} />}
          />

          <View style={styles.headerCenter}>
            <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
              {currentWakeUpTime ? 'Edit Wake-up' : 'Log Wake-up'}
            </Text>
            <Text style={[styles.headerSub, { color: theme.colors.textMuted }]}>
              Goal {formatWakeTimeDisplay(targetWakeUp)}
            </Text>
          </View>

          <View style={styles.headerRight}>
            {currentWakeUpTime && onReset ? (
              <Pressable
                onPress={() => {
                  onReset();
                  onClose();
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Remove wake-up entry"
                style={({ pressed }) => [pressed && { opacity: 0.65 }]}>
                <Text style={[styles.clearText, { color: theme.colors.error }]}>Clear</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          bounces={false}
          keyboardShouldPersistTaps="handled">
          {/* Clean Wheel Card */}
          <View
            style={[
              styles.wheelCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}>
            <View style={styles.wheelWrap}>
              <View
                pointerEvents="none"
                style={[
                  styles.selectionBand,
                  {
                    backgroundColor: theme.colors.surfaceAlt,
                    borderColor: theme.colors.borderSubtle,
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
              <Text style={[styles.colon, { color: theme.colors.textMuted }]}>:</Text>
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

            {/* Single subtle status line */}
            <HStack align="center" justify="center" gap={6} style={styles.statusRow}>
              <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
              <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
            </HStack>
          </View>

          {/* Balanced 4-pill quick adjustments */}
          <HStack gap={8} style={styles.quickRow}>
            {quickActions.map((item) => (
              <Pressable
                key={item.label}
                onPress={item.onPress}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                style={({ pressed }) => [
                  styles.quickChip,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                  pressed && { opacity: 0.7 },
                ]}>
                <Text style={[styles.quickChipText, { color: theme.colors.text }]}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </HStack>

          {/* Full-width Primary Save CTA */}
          <Button
            title={`Save · ${formatted12h}`}
            onPress={() => {
              onSave(time24h);
              onClose();
            }}
            variant="primary"
            size="lg"
            fullWidth
            haptic={false}
            style={styles.saveBtn}
            accessibilityLabel={`Save wake-up time ${formatted12h}`}
          />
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
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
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
    paddingBottom: 6,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    marginBottom: PrimitiveTokens.space[3],
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 17,
    lineHeight: 22,
    includeFontPadding: false,
  },
  headerSub: {
    fontFamily: PrimitiveTokens.font.family.medium,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  headerRight: {
    minWidth: 40,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  clearText: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 14,
  },
  wheelCard: {
    borderWidth: 1,
    borderRadius: PrimitiveTokens.radius['2xl'],
    paddingVertical: PrimitiveTokens.space[4],
    paddingHorizontal: PrimitiveTokens.space[3],
  },
  wheelWrap: {
    height: ITEM_HEIGHT * VISIBLE_ROWS,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: PrimitiveTokens.space[2],
    position: 'relative',
  },
  selectionBand: {
    position: 'absolute',
    left: 4,
    right: 4,
    top: ITEM_HEIGHT,
    height: ITEM_HEIGHT,
    borderRadius: PrimitiveTokens.radius.lg,
    borderWidth: 1,
  },
  colon: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 26,
    lineHeight: 30,
    marginHorizontal: 2,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  statusRow: {
    marginTop: PrimitiveTokens.space[3],
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 13,
    lineHeight: 18,
    includeFontPadding: false,
  },
  quickRow: {
    marginTop: PrimitiveTokens.space[3],
  },
  quickChip: {
    flex: 1,
    height: 38,
    borderRadius: PrimitiveTokens.radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickChipText: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 13,
    includeFontPadding: false,
  },
  saveBtn: {
    marginTop: PrimitiveTokens.space[4],
    height: 52,
    borderRadius: PrimitiveTokens.radius.lg,
  },
});
