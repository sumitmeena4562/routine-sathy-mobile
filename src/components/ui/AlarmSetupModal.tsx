import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Linking,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/hooks/use-theme';
import { useAlarmContext } from '@/context/AlarmContext';
import { PrimitiveTokens } from '@/theme/tokens.generated';
import { AmbientAtmosphere } from './AmbientAtmosphere';
import { Badge } from './Badge';
import { HStack } from './Box';
import { Button } from './Button';
import { Card } from './Card';
import { IconButton } from './IconButton';
import { ScaledText as Text } from './Text';
import { ToggleSwitch } from './ToggleSwitch';
import { AlarmMissionType, AlarmSoundId } from '@/types/alarm';
import {
  formatAlarmTime12hr,
  getAlarmCountdown,
  getNextAlarmDate,
} from '@/utils/circadianAlarm';
import { alarmAudio } from '@/services/alarmAudio';
import { alarmScheduler } from '@/services/alarmScheduler';

export interface AlarmSetupModalProps {
  visible: boolean;
  onClose: () => void;
  targetWakeUp?: string;
}

const ITEM_HEIGHT = 40;
const WHEEL_HEIGHT = ITEM_HEIGHT * 3; // 120px (prev / selected / next)

const HOURS_12 = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const PERIODS = ['AM', 'PM'];

const DAY_PILLS = [
  { id: 0, short: 'S', full: 'Sunday' },
  { id: 1, short: 'M', full: 'Monday' },
  { id: 2, short: 'T', full: 'Tuesday' },
  { id: 3, short: 'W', full: 'Wednesday' },
  { id: 4, short: 'T', full: 'Thursday' },
  { id: 5, short: 'F', full: 'Friday' },
  { id: 6, short: 'S', full: 'Saturday' },
];

const SOUND_OPTIONS: {
  id: AlarmSoundId;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'sunrise-forest', label: 'Sunrise', icon: 'sunny-outline' },
  { id: 'ocean-waves', label: 'Ocean', icon: 'water-outline' },
  { id: 'zen-bowl', label: 'Zen', icon: 'notifications-outline' },
  { id: 'energetic-dawn', label: 'Dawn', icon: 'flash-outline' },
];

const SNOOZE_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: 'Off' },
  { value: 5, label: '5 min' },
  { value: 10, label: '10 min' },
];

const MISSION_OPTIONS: { value: AlarmMissionType; label: string }[] = [
  { value: 'none', label: 'Swipe' },
  { value: 'water', label: 'Water' },
  { value: 'math', label: 'Math' },
];

function parseMinutesFromHHMM(hhmm: string): number {
  const [hStr, mStr] = (hhmm || '06:00').split(':');
  const h = Math.max(0, Math.min(23, parseInt(hStr, 10) || 0));
  const m = Math.max(0, Math.min(59, parseInt(mStr, 10) || 0));
  return h * 60 + m;
}

function toHHMM(totalMinutes: number): string {
  const norm = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function getRelativeDayLabel(target: Date): string {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetStart = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const diffDays = Math.round((targetStart.getTime() - todayStart.getTime()) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  return DAY_PILLS[target.getDay()]?.full ?? '';
}

interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

function SegmentedControl<T extends string | number>({
  options,
  selectedValue,
  onSelect,
  bgColor,
  activeBgColor,
  activeBorderColor,
  textColor,
  activeTextColor,
  compact = false,
}: {
  options: SegmentedOption<T>[];
  selectedValue: T;
  onSelect: (val: T) => void;
  bgColor: string;
  activeBgColor: string;
  activeBorderColor: string;
  textColor: string;
  activeTextColor: string;
  compact?: boolean;
}) {
  return (
    <View style={[styles.segTrack, { backgroundColor: bgColor }]}>
      {options.map((opt) => {
        const active = opt.value === selectedValue;
        return (
          <Pressable
            key={String(opt.value)}
            onPress={() => onSelect(opt.value)}
            style={[
              compact ? styles.segBtnCompact : styles.segBtn,
              active && {
                backgroundColor: activeBgColor,
                borderColor: activeBorderColor,
                borderWidth: 1,
              },
            ]}>
            <Text
              style={[
                compact ? styles.segTextCompact : styles.segText,
                { color: active ? activeTextColor : textColor },
              ]}
              numberOfLines={1}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

interface WheelColumnProps {
  items: string[];
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  width: number;
  isPeriod?: boolean;
  circular?: boolean;
  mutedColor: string;
  selectedColor: string;
  accessibilityLabel: string;
}

const WheelColumn = memo(function WheelColumn({
  items,
  selectedIndex,
  onSelectIndex,
  width,
  isPeriod = false,
  circular = false,
  mutedColor,
  selectedColor,
  accessibilityLabel,
}: WheelColumnProps) {
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const isDraggingRef = useRef(false);
  const baseCount = items.length;
  // Render 1 extra wrap item on each end instead of 3x cloning to keep node count low & scrolling fast
  const renderedItems = useMemo(
    () => (circular && baseCount > 1 ? [items[baseCount - 1], ...items, items[0]] : items),
    [circular, baseCount, items]
  );
  const leadOffset = circular && baseCount > 1 ? 1 : 0;
  const lastHapticIdxRef = useRef<number>(leadOffset + selectedIndex);

  useEffect(() => {
    if (!isDraggingRef.current) {
      lastHapticIdxRef.current = leadOffset + selectedIndex;
      scrollRef.current?.scrollTo({
        y: (leadOffset + selectedIndex) * ITEM_HEIGHT,
        animated: false,
      });
    }
  }, [selectedIndex, leadOffset]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!isDraggingRef.current) return;
      const rawIdx = Math.max(
        0,
        Math.min(
          renderedItems.length - 1,
          Math.round(e.nativeEvent.contentOffset.y / ITEM_HEIGHT)
        )
      );
      if (rawIdx !== lastHapticIdxRef.current) {
        lastHapticIdxRef.current = rawIdx;
        if (Platform.OS !== 'web') {
          Haptics.selectionAsync().catch(() => {});
        }
      }
    },
    [renderedItems.length]
  );

  const commitOffset = useCallback(
    (offsetY: number) => {
      const rawIdx = Math.max(
        0,
        Math.min(renderedItems.length - 1, Math.round(offsetY / ITEM_HEIGHT))
      );
      let logicalIdx = rawIdx;
      if (circular && baseCount > 1) {
        if (rawIdx === 0) {
          logicalIdx = baseCount - 1;
          lastHapticIdxRef.current = leadOffset + logicalIdx;
          scrollRef.current?.scrollTo({
            y: (leadOffset + logicalIdx) * ITEM_HEIGHT,
            animated: false,
          });
        } else if (rawIdx === renderedItems.length - 1) {
          logicalIdx = 0;
          lastHapticIdxRef.current = leadOffset;
          scrollRef.current?.scrollTo({
            y: leadOffset * ITEM_HEIGHT,
            animated: false,
          });
        } else {
          logicalIdx = rawIdx - 1;
        }
      }
      if (logicalIdx !== selectedIndex) {
        onSelectIndex(logicalIdx);
      }
    },
    [renderedItems.length, circular, baseCount, leadOffset, selectedIndex, onSelectIndex]
  );

  const handleMomentumEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      isDraggingRef.current = false;
      commitOffset(e.nativeEvent.contentOffset.y);
    },
    [commitOffset]
  );

  const handleScrollEndDrag = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const vy = e.nativeEvent.velocity?.y ?? 0;
      if (Math.abs(vy) < 0.05) {
        isDraggingRef.current = false;
        commitOffset(e.nativeEvent.contentOffset.y);
      }
    },
    [commitOffset]
  );

  return (
    <ScrollView
      ref={scrollRef}
      style={[styles.wheelCol, { width }]}
      showsVerticalScrollIndicator={false}
      snapToInterval={ITEM_HEIGHT}
      decelerationRate="fast"
      nestedScrollEnabled
      removeClippedSubviews={Platform.OS === 'android'}
      scrollEventThrottle={16}
      onScroll={handleScroll}
      accessibilityLabel={accessibilityLabel}
      onScrollBeginDrag={() => {
        isDraggingRef.current = true;
      }}
      onScrollEndDrag={handleScrollEndDrag}
      onMomentumScrollEnd={handleMomentumEnd}
      contentContainerStyle={styles.wheelContent}>
      <View style={styles.wheelSpacer} />
      {renderedItems.map((item, rawIdx) => {
        const logicalIdx =
          circular && baseCount > 1
            ? rawIdx === 0
              ? baseCount - 1
              : rawIdx === renderedItems.length - 1
                ? 0
                : rawIdx - 1
            : rawIdx;
        const isSelected = logicalIdx === selectedIndex;
        return (
          <Pressable
            key={`${item}-${rawIdx}`}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            onPress={() => {
              if (Platform.OS !== 'web' && !isSelected) {
                Haptics.selectionAsync().catch(() => {});
              }
              scrollRef.current?.scrollTo({ y: rawIdx * ITEM_HEIGHT, animated: true });
              onSelectIndex(logicalIdx);
            }}
            style={styles.wheelItem}>
            <Text
              style={[
                isPeriod ? styles.wheelPeriodText : styles.wheelDigitText,
                isSelected &&
                  (isPeriod ? styles.wheelPeriodTextSelected : styles.wheelDigitTextSelected),
                { color: isSelected ? selectedColor : mutedColor },
              ]}>
              {item}
            </Text>
          </Pressable>
        );
      })}
      <View style={styles.wheelSpacer} />
    </ScrollView>
  );
});

function AlarmSetupContent({
  onClose,
  targetWakeUp = '06:00',
}: {
  onClose: () => void;
  targetWakeUp?: string;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const availableWidth = Math.max(280, screenWidth - insets.left - insets.right);
  const isSmallPhone = availableWidth < 360;
  const isLargePhone = availableWidth >= 430 && availableWidth < 768;
  const isTablet = availableWidth >= 768;
  const horizontalPad = isSmallPhone ? PrimitiveTokens.space[3] : PrimitiveTokens.space[4];
  const containerMaxWidth = isTablet ? 520 : isLargePhone ? 460 : 440;
  const hourMinWidth = isSmallPhone ? 62 : isTablet ? 90 : 78;
  const periodWidth = isSmallPhone ? 54 : isTablet ? 76 : 68;
  const kbInputWidth = isSmallPhone ? 58 : isTablet ? 82 : 70;
  const kbControlHeight = isSmallPhone ? 52 : 60;
  const dayCircleSize = isSmallPhone ? 34 : isTablet ? 46 : 40;

  const { config, updateConfig, alarmSyncIssue } = useAlarmContext();

  const [enabled, setEnabled] = useState<boolean>(config.enabled);
  const [totalMinutes, setTotalMinutes] = useState<number>(() =>
    parseMinutesFromHHMM(config.time || '06:00')
  );
  const [selectedDays, setSelectedDays] = useState<number[]>(
    config.days && config.days.length > 0 ? [...config.days].sort((a, b) => a - b) : [1, 2, 3, 4, 5]
  );
  const [selectedSound, setSelectedSound] = useState<AlarmSoundId>(config.sound || 'sunrise-forest');
  const [gradualRamp, setGradualRamp] = useState<boolean>((config.gradualRampMinutes ?? 0) > 0);
  const [bedtimeReminder, setBedtimeReminder] = useState<boolean>(
    config.bedtimeReminderEnabled ?? true
  );
  const [snoozeMinutes, setSnoozeMinutes] = useState<number>(config.snoozeMinutes ?? 5);
  const [mission, setMission] = useState<AlarmMissionType>(config.mission || 'water');

  const [editingTime, setEditingTime] = useState(false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [saving, setSaving] = useState(false);

  const hour12 = Math.floor(totalMinutes / 60) % 12 || 12;
  const minuteVal = totalMinutes % 60;
  const periodVal = totalMinutes >= 720 ? 'PM' : 'AM';

  const [kbHourText, setKbHourText] = useState(String(hour12));
  const [kbMinText, setKbMinText] = useState(String(minuteVal).padStart(2, '0'));

  useEffect(() => {
    return () => {
      alarmAudio.stop();
    };
  }, []);

  const time24h = useMemo(() => toHHMM(totalMinutes), [totalMinutes]);
  const formatted12h = useMemo(() => formatAlarmTime12hr(time24h), [time24h]);

  const setTimeParts = useCallback((h12: number, min: number, period: 'AM' | 'PM') => {
    const h24 = (h12 % 12) + (period === 'PM' ? 12 : 0);
    setTotalMinutes(h24 * 60 + min);
  }, []);

  const applyTypedTime = useCallback(
    (hRaw: string, mRaw: string, periodOverride?: 'AM' | 'PM') => {
      const hParsed = Math.max(1, Math.min(12, parseInt(hRaw, 10) || hour12));
      const mParsed = Math.max(0, Math.min(59, parseInt(mRaw, 10) || 0));
      setTimeParts(hParsed, mParsed, periodOverride ?? (periodVal as 'AM' | 'PM'));
    },
    [hour12, periodVal, setTimeParts]
  );

  const repeatPreset = useMemo(() => {
    const key = [...selectedDays].sort((a, b) => a - b).join(',');
    if (key === '0,1,2,3,4,5,6') return 'every';
    if (key === '1,2,3,4,5') return 'week';
    if (key === '0,6') return 'weekend';
    return 'custom';
  }, [selectedDays]);

  const repeatLabel = useMemo(() => {
    if (repeatPreset === 'every') return 'Every day';
    if (repeatPreset === 'week') return 'Weekdays';
    if (repeatPreset === 'weekend') return 'Weekends';
    return selectedDays.map((d) => DAY_PILLS[d]?.full.slice(0, 3)).filter(Boolean).join(', ');
  }, [repeatPreset, selectedDays]);

  const handleSelectRepeatPreset = useCallback((preset: 'every' | 'week' | 'weekend') => {
    if (preset === 'every') setSelectedDays([0, 1, 2, 3, 4, 5, 6]);
    else if (preset === 'week') setSelectedDays([1, 2, 3, 4, 5]);
    else setSelectedDays([0, 6]);
  }, []);

  const handleToggleDay = useCallback((dayId: number) => {
    setSelectedDays((prev) => {
      if (prev.includes(dayId)) {
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== dayId);
      }
      return [...prev, dayId].sort((a, b) => a - b);
    });
  }, []);

  const nextRingDate = useMemo(
    () =>
      getNextAlarmDate({
        ...config,
        enabled,
        time: time24h,
        days: selectedDays,
        lastDismissedDate: undefined,
      }),
    [config, enabled, time24h, selectedDays]
  );

  const countdownText = useMemo(
    () =>
      getAlarmCountdown({
        ...config,
        enabled,
        time: time24h,
        days: selectedDays,
        lastDismissedDate: undefined,
      }),
    [config, enabled, time24h, selectedDays]
  );

  const targetMinutes = useMemo(() => parseMinutesFromHHMM(targetWakeUp), [targetWakeUp]);
  const isPastGoal = enabled && totalMinutes - targetMinutes > 15;

  const handleSelectSound = useCallback(async (soundId: AlarmSoundId) => {
    setSelectedSound(soundId);
    await alarmAudio.playPreview(soundId);
  }, []);

  const handleSave = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    await alarmAudio.stop();
    try {
      await updateConfig({
        enabled,
        time: time24h,
        days: selectedDays,
        sound: selectedSound,
        gradualRampMinutes: gradualRamp ? 2 : 0,
        bedtimeReminderEnabled: bedtimeReminder,
        snoozeMinutes,
        mission,
        lastDismissedDate: undefined,
        lastDismissedTime: undefined,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }, [
    saving,
    updateConfig,
    enabled,
    time24h,
    selectedDays,
    selectedSound,
    gradualRamp,
    bedtimeReminder,
    snoozeMinutes,
    mission,
    onClose,
  ]);

  const handleClose = useCallback(() => {
    alarmAudio.stop();
    onClose();
  }, [onClose]);

  const isDark = theme.isDark;
  const bgColor = theme.colors.background;
  const cardBg = theme.colors.surface;
  const cardAltBg = theme.colors.surfaceAlt;
  const lineColor = theme.colors.border;
  const heroBorder = isDark ? PrimitiveTokens.color.forest.heroBorder : theme.colors.border;
  const heroGradient: [string, string] = isDark
    ? [PrimitiveTokens.color.forest.heroStart, PrimitiveTokens.color.forest.card]
    : [PrimitiveTokens.color.fern[50], theme.colors.surface];
  const accentColor = isDark ? PrimitiveTokens.color.fern.accent : PrimitiveTokens.color.forest[600];
  const accentTextColor = isDark ? PrimitiveTokens.color.forest[950] : PrimitiveTokens.color.neutral[0];
  const mutedText = theme.colors.textMuted;
  const okBgForSound = isDark ? 'rgba(74, 222, 128, 0.14)' : PrimitiveTokens.color.fern[50];
  const warnBg = isDark ? 'rgba(251, 191, 36, 0.12)' : PrimitiveTokens.color.amber[50];

  const activeSoundLabel = SOUND_OPTIONS.find((s) => s.id === selectedSound)?.label || 'Sunrise';
  const activeMissionLabel = MISSION_OPTIONS.find((m) => m.value === mission)?.label || 'Water';
  const activeSnoozeLabel = snoozeMinutes === 0 ? 'off' : `${snoozeMinutes} min`;

  return (
    <View style={[styles.screen, { backgroundColor: bgColor }]}>
      <AmbientAtmosphere />
      <View
        style={[
          styles.innerContainer,
          {
            maxWidth: containerMaxWidth,
            paddingLeft: Math.max(insets.left, horizontalPad),
            paddingRight: Math.max(insets.right, horizontalPad),
            paddingTop: insets.top + (Platform.OS === 'android' ? PrimitiveTokens.space[2] : PrimitiveTokens.space[1]),
          },
        ]}>
        {/* Header (matches Today page IconButton) */}
        <HStack justify="space-between" align="center" style={styles.topBar}>
          <IconButton
            onPress={handleClose}
            variant="outline"
            size="md"
            shape="circle"
            haptic={false}
            accessibilityLabel="Close alarm settings"
            style={{
              width: 44,
              height: 44,
              backgroundColor: cardBg,
              borderColor: lineColor,
            }}
            icon={<Ionicons name="close" size={20} color={theme.colors.text} />}
          />

          <Text style={[styles.headerTitle, { color: theme.colors.text }]}>Set Alarm</Text>

          <View style={styles.topSwitchWrap}>
            <ToggleSwitch
              value={enabled}
              onValueChange={setEnabled}
              accessibilityLabel="Enable or disable alarm"
            />
          </View>
        </HStack>

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + 96 },
          ]}>
          {alarmSyncIssue && (
            <View style={[styles.goalWarnRow, { backgroundColor: warnBg, marginBottom: 10 }]}>
              <Badge
                label={
                  alarmSyncIssue === 'permission_denied'
                    ? 'Notifications disabled'
                    : alarmSyncIssue === 'exact_alarm_denied'
                      ? 'Exact alarms off'
                      : 'Alarm schedule error'
                }
                variant="warning"
                size="md"
                style={{ alignSelf: 'center' }}
              />
              <Button
                title="Fix"
                onPress={() => {
                  if (alarmSyncIssue === 'exact_alarm_denied') {
                    alarmScheduler.requestExactAlarmPermission();
                  } else {
                    Linking.openSettings().catch(() => {});
                  }
                }}
                variant="secondary"
                size="sm"
                pill
                haptic={false}
                style={{ height: 28, paddingHorizontal: 14 }}
                textStyle={{ fontSize: 12 }}
              />
            </View>
          )}

          {/* 1. TIME SPINNER */}
          <LinearGradient
            colors={heroGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.heroCard, { borderColor: heroBorder }]}>
            <HStack justify="space-between" align="center" style={styles.heroTopRow}>
              <Text style={[styles.heroEyebrow, { color: accentColor }]}>WAKE-UP TIME</Text>
              <Button
                title={editingTime ? 'Wheel' : 'Type'}
                onPress={() => {
                  if (!editingTime) {
                    setKbHourText(String(hour12));
                    setKbMinText(String(minuteVal).padStart(2, '0'));
                  }
                  setEditingTime((v) => !v);
                }}
                variant="outline"
                size="sm"
                pill
                haptic={false}
                icon={
                  <Ionicons
                    name={editingTime ? 'options-outline' : 'keypad-outline'}
                    size={13}
                    color={theme.colors.text}
                  />
                }
                accessibilityLabel={editingTime ? 'Use scroll wheel' : 'Type time'}
              />
            </HStack>

            <View style={{ opacity: enabled ? 1 : 0.4 }}>
              {!editingTime ? (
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
                  <WheelColumn
                    items={HOURS_12}
                    selectedIndex={hour12 - 1}
                    onSelectIndex={(idx) =>
                      setTimeParts(idx + 1, minuteVal, periodVal as 'AM' | 'PM')
                    }
                    width={hourMinWidth}
                    circular
                    mutedColor={mutedText}
                    selectedColor={theme.colors.text}
                    accessibilityLabel="Hour"
                  />
                  <Text style={[styles.wheelColon, { color: accentColor }]}>:</Text>
                  <WheelColumn
                    items={MINUTES_60}
                    selectedIndex={minuteVal}
                    onSelectIndex={(idx) =>
                      setTimeParts(hour12, idx, periodVal as 'AM' | 'PM')
                    }
                    width={hourMinWidth}
                    circular
                    mutedColor={mutedText}
                    selectedColor={theme.colors.text}
                    accessibilityLabel="Minute"
                  />
                  <WheelColumn
                    items={PERIODS}
                    selectedIndex={periodVal === 'PM' ? 1 : 0}
                    onSelectIndex={(idx) =>
                      setTimeParts(hour12, minuteVal, idx === 1 ? 'PM' : 'AM')
                    }
                    width={periodWidth}
                    isPeriod
                    mutedColor={mutedText}
                    selectedColor={theme.colors.text}
                    accessibilityLabel="AM or PM"
                  />
                </View>
              ) : (
                <View style={styles.kbRow}>
                  <TextInput
                    value={kbHourText}
                    onChangeText={(txt) => {
                      const clean = txt.replace(/[^0-9]/g, '').slice(0, 2);
                      setKbHourText(clean);
                      if (clean.length > 0) applyTypedTime(clean, kbMinText);
                    }}
                    keyboardType="number-pad"
                    maxLength={2}
                    autoFocus
                    selectTextOnFocus
                    accessibilityLabel="Hour"
                    style={[
                      styles.kbInput,
                      {
                        width: kbInputWidth,
                        height: kbControlHeight,
                        fontSize: isSmallPhone ? 24 : 28,
                        backgroundColor: cardAltBg,
                        borderColor: accentColor,
                        color: theme.colors.text,
                      },
                    ]}
                  />
                  <Text style={[styles.wheelColon, { color: accentColor }]}>:</Text>
                  <TextInput
                    value={kbMinText}
                    onChangeText={(txt) => {
                      const clean = txt.replace(/[^0-9]/g, '').slice(0, 2);
                      setKbMinText(clean);
                      if (clean.length === 2) applyTypedTime(kbHourText, clean);
                    }}
                    onBlur={() => applyTypedTime(kbHourText, kbMinText)}
                    keyboardType="number-pad"
                    maxLength={2}
                    selectTextOnFocus
                    accessibilityLabel="Minute"
                    style={[
                      styles.kbInput,
                      {
                        width: kbInputWidth,
                        height: kbControlHeight,
                        fontSize: isSmallPhone ? 24 : 28,
                        backgroundColor: cardAltBg,
                        borderColor: accentColor,
                        color: theme.colors.text,
                      },
                    ]}
                  />
                  <Button
                    title={periodVal}
                    onPress={() => {
                      applyTypedTime(kbHourText, kbMinText, periodVal === 'AM' ? 'PM' : 'AM');
                    }}
                    variant="secondary"
                    size="md"
                    haptic={false}
                    style={{
                      height: kbControlHeight,
                      paddingHorizontal: isSmallPhone ? 12 : 16,
                      borderRadius: PrimitiveTokens.radius.lg,
                    }}
                    textStyle={{ fontSize: isSmallPhone ? 14 : 16 }}
                    accessibilityLabel={`Toggle AM or PM, currently ${periodVal}`}
                  />
                  <Button
                    title="OK"
                    onPress={() => {
                      applyTypedTime(kbHourText, kbMinText);
                      setEditingTime(false);
                    }}
                    variant="primary"
                    size="md"
                    haptic={false}
                    style={{
                      height: kbControlHeight,
                      paddingHorizontal: isSmallPhone ? 12 : 16,
                      borderRadius: PrimitiveTokens.radius.lg,
                    }}
                  />
                </View>
              )}
            </View>

            {/* Single Line Status */}
            <View style={[styles.summaryBox, { borderTopColor: lineColor }]}>
              {enabled && nextRingDate ? (
                <Text style={[styles.ringTitle, { color: theme.colors.text }]}>
                  Rings {getRelativeDayLabel(nextRingDate)} at {formatted12h}{' '}
                  <Text style={[styles.ringCountdown, { color: accentColor }]}>
                    ({countdownText})
                  </Text>
                </Text>
              ) : (
                <Text style={[styles.ringTitle, { color: mutedText }]}>
                  Alarm is turned off
                </Text>
              )}

              {isPastGoal && (
                <View style={[styles.goalWarnRow, { backgroundColor: warnBg }]}>
                  <Badge
                    label={`After ${formatAlarmTime12hr(targetWakeUp)} goal`}
                    variant="warning"
                    size="md"
                    style={{ alignSelf: 'center', height: 34, paddingHorizontal: 14 }}
                    textStyle={{ fontSize: 13 }}
                  />
                  <Button
                    title={`Set ${formatAlarmTime12hr(targetWakeUp)}`}
                    onPress={() => {
                      setEditingTime(false);
                      setTotalMinutes(targetMinutes);
                    }}
                    variant="secondary"
                    size="sm"
                    pill
                    haptic={false}
                    style={{ height: 34, paddingHorizontal: 14 }}
                    textStyle={{ fontSize: 13 }}
                  />
                </View>
              )}
            </View>
          </LinearGradient>

          {/* 2. REPEAT */}
          <HStack justify="space-between" align="center" style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: mutedText }]}>REPEAT</Text>
            <Text style={[styles.sectionRight, { color: accentColor }]}>{repeatLabel}</Text>
          </HStack>
          <Card
            variant="surface"
            padding={PrimitiveTokens.space[4]}
            radius={PrimitiveTokens.radius['2xl']}
            shadow="none">
            <SegmentedControl
              options={[
                { value: 'every', label: 'Every day' },
                { value: 'week', label: 'Weekdays' },
                { value: 'weekend', label: 'Weekends' },
              ]}
              selectedValue={repeatPreset}
              onSelect={(val) => {
                if (val === 'every' || val === 'week' || val === 'weekend') {
                  handleSelectRepeatPreset(val);
                }
              }}
              bgColor={cardAltBg}
              activeBgColor={bgColor}
              activeBorderColor={heroBorder}
              textColor={mutedText}
              activeTextColor={theme.colors.text}
            />

            <View style={styles.daysRow}>
              {DAY_PILLS.map((day) => {
                const active = selectedDays.includes(day.id);
                return (
                  <Pressable
                    key={day.id}
                    onPress={() => handleToggleDay(day.id)}
                    accessibilityRole="button"
                    accessibilityLabel={day.full}
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.dayCircle,
                      {
                        width: dayCircleSize,
                        height: dayCircleSize,
                        backgroundColor: active ? accentColor : cardBg,
                        borderColor: active ? accentColor : lineColor,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.dayCircleText,
                        {
                          fontSize: isSmallPhone ? 12 : isTablet ? 15 : 14,
                          color: active ? accentTextColor : mutedText,
                        },
                      ]}>
                      {day.short}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Card>

          {/* 3. MORE OPTIONS (Collapsed by default) */}
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: mutedText }]}>MORE OPTIONS</Text>
          </View>
          <Card
            variant="surface"
            padding={0}
            radius={PrimitiveTokens.radius['2xl']}
            shadow="none"
            style={styles.optionsCard}>
            <Pressable
              onPress={() => setShowMoreOptions((v) => !v)}
              style={styles.optionRow}>
              <View style={[styles.iconBox, { backgroundColor: cardAltBg }]}>
                <Ionicons name="settings-outline" size={18} color={mutedText} />
              </View>
              <View style={styles.optionGrow}>
                <Text style={[styles.optionTitle, { color: theme.colors.text }]}>
                  Sound, snooze, dismiss
                </Text>
                <Text style={[styles.optionSub, { color: mutedText }]} numberOfLines={1}>
                  {activeSoundLabel} · Snooze {activeSnoozeLabel} · {activeMissionLabel}
                </Text>
              </View>
              <Ionicons
                name={showMoreOptions ? 'caret-up' : 'caret-down'}
                size={14}
                color={mutedText}
              />
            </Pressable>

            {showMoreOptions && (
              <>
                <View style={[styles.soundList, { borderTopColor: lineColor }]}>
                  {SOUND_OPTIONS.map((s) => {
                    const active = selectedSound === s.id;
                    return (
                      <Pressable
                        key={s.id}
                        onPress={() => handleSelectSound(s.id)}
                        style={styles.soundOptionRow}>
                        <View style={styles.soundOptionLeft}>
                          <View
                            style={[
                              styles.iconBox,
                              {
                                backgroundColor: active ? okBgForSound : cardAltBg,
                              },
                            ]}>
                            <Ionicons
                              name={s.icon}
                              size={17}
                              color={active ? accentColor : mutedText}
                            />
                          </View>
                          <Text style={[styles.soundOptionText, { color: theme.colors.text }]}>
                            {s.label}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.radioOuter,
                            { borderColor: active ? accentColor : lineColor },
                          ]}>
                          {active && (
                            <View style={[styles.radioInner, { backgroundColor: accentColor }]} />
                          )}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={[styles.optionRow, styles.rowBorder, { borderTopColor: lineColor }]}>
                  <View style={[styles.iconBox, { backgroundColor: cardAltBg }]}>
                    <Ionicons name="trending-up-outline" size={18} color={accentColor} />
                  </View>
                  <View style={styles.optionGrow}>
                    <Text style={[styles.optionTitle, { color: theme.colors.text }]}>
                      Gentle wake-up
                    </Text>
                    <Text style={[styles.optionSub, { color: mutedText }]}>
                      Volume rises slowly over 2 minutes
                    </Text>
                  </View>
                  <ToggleSwitch
                    value={gradualRamp}
                    onValueChange={setGradualRamp}
                    accessibilityLabel="Gentle wake-up"
                  />
                </View>

                <View style={[styles.optionRow, styles.rowBorder, { borderTopColor: lineColor }]}>
                  <View style={[styles.iconBox, { backgroundColor: cardAltBg }]}>
                    <Ionicons name="moon" size={17} color={PrimitiveTokens.color.amber[400]} />
                  </View>
                  <View style={styles.optionGrow}>
                    <Text style={[styles.optionTitle, { color: theme.colors.text }]}>
                      Bedtime reminder
                    </Text>
                    <Text style={[styles.optionSub, { color: mutedText }]}>
                      Reminds you 30 min before bedtime
                    </Text>
                  </View>
                  <ToggleSwitch
                    value={bedtimeReminder}
                    onValueChange={setBedtimeReminder}
                    accessibilityLabel="Bedtime reminder"
                  />
                </View>

                <View style={[styles.optionRow, styles.rowBorder, { borderTopColor: lineColor }]}>
                  <View style={[styles.iconBox, { backgroundColor: cardAltBg }]}>
                    <Ionicons name="bed-outline" size={18} color={PrimitiveTokens.color.sky[400]} />
                  </View>
                  <View style={styles.optionGrow}>
                    <Text style={[styles.optionTitle, { color: theme.colors.text }]}>Snooze</Text>
                  </View>
                  <View style={styles.inlineSegWrap}>
                    <SegmentedControl
                      options={SNOOZE_OPTIONS}
                      selectedValue={snoozeMinutes}
                      onSelect={setSnoozeMinutes}
                      bgColor={cardAltBg}
                      activeBgColor={bgColor}
                      activeBorderColor={lineColor}
                      textColor={mutedText}
                      activeTextColor={theme.colors.text}
                      compact
                    />
                  </View>
                </View>

                <View style={[styles.optionRow, styles.rowBorder, { borderTopColor: lineColor }]}>
                  <View style={[styles.iconBox, { backgroundColor: cardAltBg }]}>
                    <Ionicons name="bulb-outline" size={18} color={PrimitiveTokens.color.rose[400]} />
                  </View>
                  <View style={styles.optionGrow}>
                    <Text style={[styles.optionTitle, { color: theme.colors.text }]}>
                      Turn off by
                    </Text>
                    <Text style={[styles.optionSub, { color: mutedText }]} numberOfLines={1}>
                      Math keeps you awake
                    </Text>
                  </View>
                  <View style={styles.inlineSegWrap}>
                    <SegmentedControl
                      options={MISSION_OPTIONS}
                      selectedValue={mission}
                      onSelect={setMission}
                      bgColor={cardAltBg}
                      activeBgColor={bgColor}
                      activeBorderColor={lineColor}
                      textColor={mutedText}
                      activeTextColor={theme.colors.text}
                      compact
                    />
                  </View>
                </View>
              </>
            )}
          </Card>
        </ScrollView>

        {/* Floating Bottom Action */}
        <View
          pointerEvents="box-none"
          style={[
            styles.bottomBar,
            {
              bottom: Math.max(insets.bottom, PrimitiveTokens.space[3]) + 6,
            },
          ]}>
          <Button
            title={enabled ? 'Save Alarm' : 'Turn Off Alarm'}
            onPress={handleSave}
            loading={saving}
            disabled={saving}
            variant={enabled ? 'primary' : 'secondary'}
            size="md"
            pill
            haptic={false}
            style={[
              styles.saveAlarmBtn,
              { width: isSmallPhone ? '76%' : isTablet ? 280 : '64%' },
            ]}
            accessibilityLabel={enabled ? 'Save alarm' : 'Turn off alarm'}
          />
        </View>
      </View>
    </View>
  );
}

export function AlarmSetupModal({ visible, onClose, targetWakeUp }: AlarmSetupModalProps) {
  if (!visible) return null;

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <AlarmSetupContent onClose={onClose} targetWakeUp={targetWakeUp} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
  },
  innerContainer: {
    flex: 1,
    width: '100%',
  },
  topBar: {
    minHeight: 52,
    marginBottom: PrimitiveTokens.space[1],
  },
  topActionBtn: {
    minWidth: 64,
    minHeight: 44,
    justifyContent: 'center',
  },
  cancelText: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 15,
  },
  headerTitle: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 18,
  },
  topSwitchWrap: {
    minWidth: 64,
    alignItems: 'flex-end',
  },
  scrollContent: {
    paddingTop: PrimitiveTokens.space[2],
  },
  heroCard: {
    borderWidth: 1,
    borderRadius: PrimitiveTokens.radius['2xl'],
    padding: PrimitiveTokens.space[4],
  },
  heroTopRow: {
    marginBottom: PrimitiveTokens.space[3],
  },
  heroEyebrow: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.2,
    includeFontPadding: false,
  },
  wheelWrap: {
    height: WHEEL_HEIGHT,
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
  wheelCol: {
    height: WHEEL_HEIGHT,
  },
  wheelContent: {
    alignItems: 'center',
  },
  wheelSpacer: {
    height: ITEM_HEIGHT,
  },
  wheelItem: {
    height: ITEM_HEIGHT,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelDigitText: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 20,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  wheelDigitTextSelected: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 28,
    lineHeight: 32,
  },
  wheelPeriodText: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 16,
    lineHeight: 20,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  wheelPeriodTextSelected: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 22,
    lineHeight: 26,
  },
  wheelColon: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 28,
    lineHeight: 32,
    marginHorizontal: 2,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  kbRow: {
    height: WHEEL_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: PrimitiveTokens.space[2],
  },
  kbInput: {
    width: 72,
    height: 60,
    borderRadius: PrimitiveTokens.radius.lg,
    borderWidth: 1.5,
    textAlign: 'center',
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 28,
  },
  kbPeriodBtn: {
    height: 60,
    paddingHorizontal: 14,
    borderRadius: PrimitiveTokens.radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kbPeriodText: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 16,
  },
  kbDoneBtn: {
    height: 60,
    paddingHorizontal: 14,
    borderRadius: PrimitiveTokens.radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kbDoneText: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 15,
  },
  summaryBox: {
    marginTop: PrimitiveTokens.space[4],
    paddingTop: PrimitiveTokens.space[3],
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: PrimitiveTokens.space[2],
  },
  ringTitle: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 14,
    textAlign: 'center',
  },
  ringCountdown: {
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  goalWarnRow: {
    borderRadius: PrimitiveTokens.radius.md,
    paddingVertical: PrimitiveTokens.space[2],
    paddingHorizontal: PrimitiveTokens.space[3],
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: PrimitiveTokens.space[2],
  },
  goalWarnText: {
    fontFamily: PrimitiveTokens.font.family.medium,
    fontSize: 12,
    flex: 1,
  },
  goalSnapBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: PrimitiveTokens.radius.sm,
    borderWidth: 1,
  },
  goalSnapBtnText: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 12,
  },
  sectionHeader: {
    marginTop: PrimitiveTokens.space[5],
    marginBottom: PrimitiveTokens.space[2],
    paddingHorizontal: PrimitiveTokens.space[1],
  },
  sectionTitle: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 12,
    letterSpacing: 1,
  },
  sectionRight: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 13,
  },
  segTrack: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: PrimitiveTokens.radius.md,
    gap: 3,
  },
  segBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: PrimitiveTokens.space[2],
  },
  segBtnCompact: {
    minHeight: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  segText: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  segTextCompact: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 12,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: PrimitiveTokens.space[3],
  },
  dayCircle: {
    borderRadius: PrimitiveTokens.radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleText: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  optionsCard: {
    paddingHorizontal: PrimitiveTokens.space[4],
    paddingVertical: PrimitiveTokens.space[1],
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[3],
    minHeight: 58,
    paddingVertical: 10,
  },
  rowBorder: {
    borderTopWidth: 1,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: PrimitiveTokens.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionGrow: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  optionTitle: {
    fontFamily: PrimitiveTokens.font.family.medium,
    fontSize: 15,
    lineHeight: 20,
    includeFontPadding: false,
  },
  optionSub: {
    fontFamily: PrimitiveTokens.font.family.regular,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
    includeFontPadding: false,
  },
  soundList: {
    borderTopWidth: 1,
    paddingVertical: PrimitiveTokens.space[1],
  },
  soundOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 50,
    paddingVertical: 5,
    paddingRight: 2,
  },
  soundOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PrimitiveTokens.space[3],
  },
  soundOptionText: {
    fontFamily: PrimitiveTokens.font.family.medium,
    fontSize: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  inlineSegWrap: {
    flexShrink: 0,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  saveAlarmBtn: {
    width: '62%',
    minWidth: 190,
    maxWidth: 240,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 8,
  },
});
