import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useAlarmContext } from '@/context/AlarmContext';
import { useAuth } from '@/context/AuthContext';
import { PrimitiveTokens } from '@/theme/tokens.generated';
import { HStack, VStack } from './Box';
import { Button } from './Button';
import { ScaledText as Text } from './Text';

export interface AlarmRingingModalProps {
  onWakeCompleted?: (result: { wakeUpTime: string; waterLogged?: number }) => void;
}

function createMathProblem(): { q: string; ans: number; options: number[] } {
  const n1 = Math.floor(Math.random() * 15) + 6;
  const n2 = Math.floor(Math.random() * 15) + 4;
  const sum = n1 + n2;
  const opts = Array.from(new Set([sum, sum - 2, sum + 3, sum + 1])).slice(0, 4);
  opts.sort(() => Math.random() - 0.5);
  return { q: `${n1} + ${n2}`, ans: sum, options: opts };
}

function AlarmSunOrb({
  orbSize,
  glowSize,
  iconSize,
  accentColor,
  iconColor,
  pulseScale,
  pulseGlow,
  compact,
}: {
  orbSize: number;
  glowSize: number;
  iconSize: number;
  accentColor: string;
  iconColor: string;
  pulseScale: SharedValue<number>;
  pulseGlow: SharedValue<number>;
  compact: boolean;
}) {
  const animatedOrbStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
  }));

  const animatedGlowStyle = useAnimatedStyle(() => ({
    opacity: pulseGlow.value,
  }));

  return (
    <View
      style={[
        styles.orbWrapper,
        {
          width: glowSize,
          height: glowSize,
          marginBottom: compact ? PrimitiveTokens.space[3] : PrimitiveTokens.space[4],
        },
      ]}>
      <Animated.View
        style={[
          styles.glowRing,
          {
            width: glowSize,
            height: glowSize,
            borderRadius: glowSize / 2,
          },
          animatedGlowStyle,
        ]}
      />
      <Animated.View
        style={[
          styles.sunriseOrb,
          {
            width: orbSize,
            height: orbSize,
            borderRadius: orbSize / 2,
            backgroundColor: accentColor,
          },
          animatedOrbStyle,
        ]}>
        <Ionicons name="sunny" size={iconSize} color={iconColor} />
      </Animated.View>
    </View>
  );
}

function AlarmMissionHeader({
  icon,
  iconColor,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  label: string;
}) {
  return (
    <HStack align="center" justify="center" gap={7}>
      <Ionicons name={icon} size={16} color={iconColor} />
      <Text style={styles.missionLine}>{label}</Text>
    </HStack>
  );
}

function AlarmSubActions({
  canSnooze,
  snoozeMinutes,
  snoozesLeft,
  maxSnoozes,
  onSnooze,
  onSkip,
  skipLabel,
  buttonHeight,
  fontSize,
}: {
  canSnooze: boolean;
  snoozeMinutes: number;
  snoozesLeft: number;
  maxSnoozes: number;
  onSnooze: () => void;
  onSkip: () => void;
  skipLabel: string;
  buttonHeight: number;
  fontSize: number;
}) {
  const snoozeText = canSnooze
    ? snoozesLeft < maxSnoozes
      ? `Snooze ${snoozeMinutes}m (${snoozesLeft})`
      : `Snooze ${snoozeMinutes} min`
    : 'No snoozes';

  return (
    <HStack gap={10} style={styles.fullWidth}>
      <Button
        title={snoozeText}
        onPress={canSnooze ? onSnooze : undefined}
        disabled={!canSnooze}
        variant="glass"
        size="md"
        pill={false}
        haptic={false}
        style={[styles.secondaryBtn, { height: buttonHeight }]}
        textStyle={[styles.secondaryBtnText, { fontSize }]}
        accessibilityLabel={snoozeText}
      />
      <Button
        title={skipLabel}
        onPress={onSkip}
        variant="glass"
        size="md"
        pill={false}
        haptic={false}
        style={[styles.secondaryBtn, { height: buttonHeight }]}
        textStyle={[styles.secondaryBtnText, { fontSize }]}
        accessibilityLabel={skipLabel}
      />
    </HStack>
  );
}

function AlarmRingingContent({ onWakeCompleted }: AlarmRingingModalProps) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const { user } = useAuth();
  const { config, dismissAlarm, snoozeAlarm, snoozeCount, maxSnoozes } = useAlarmContext();

  const availableWidth = Math.max(280, screenWidth - insets.left - insets.right);
  const availableHeight = Math.max(480, screenHeight - insets.top - insets.bottom);
  const isSmallPhone = availableWidth < 360;
  const isShortScreen = availableHeight < 660;
  const isTablet = availableWidth >= 768;
  const isLandscape = screenWidth > screenHeight;

  const horizontalPad = isSmallPhone ? 16 : isTablet ? 28 : 20;
  const containerMaxWidth = isTablet
    ? 440
    : isLandscape
      ? 380
      : Math.min(360, availableWidth - horizontalPad * 2);

  const orbSize = isShortScreen ? 56 : isSmallPhone ? 60 : isTablet ? 80 : 68;
  const glowSize = orbSize + (isShortScreen ? 18 : 24);
  const orbIconSize = isShortScreen ? 26 : isSmallPhone ? 28 : isTablet ? 36 : 32;
  const clockFontSize = isShortScreen ? 56 : isSmallPhone ? 60 : isTablet ? 84 : 70;
  const primaryBtnHeight = isShortScreen ? 48 : isTablet ? 58 : 54;
  const secondaryBtnHeight = isShortScreen ? 42 : isTablet ? 50 : 46;
  const secondaryFontSize = isSmallPhone ? 13 : 14;

  const firstName = user?.name ? user.name.split(' ')[0] : '';
  const greetingText = firstName ? `Good morning, ${firstName}` : 'Good morning';

  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [mathProblem] = useState(createMathProblem);
  const [mathError, setMathError] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const snoozesLeft = Math.max(0, maxSnoozes - snoozeCount);
  const canSnooze = (config.snoozeMinutes ?? 5) > 0 && snoozesLeft > 0;

  const pulseScale = useSharedValue(1);
  const pulseGlow = useSharedValue(0.65);

  useEffect(() => {
    pulseScale.value = withRepeat(
      withSequence(
        withTiming(1.06, { duration: 1500 }),
        withTiming(1.0, { duration: 1500 })
      ),
      -1,
      true
    );
    pulseGlow.value = withRepeat(
      withSequence(
        withTiming(1.0, { duration: 1500 }),
        withTiming(0.55, { duration: 1500 })
      ),
      -1,
      true
    );
  }, [pulseScale, pulseGlow]);

  const handleMathAnswer = async (selected: number) => {
    if (selected === mathProblem.ans) {
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      await dismissAlarm();
      onWakeCompleted?.({ wakeUpTime: config.time });
    } else {
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
      setMathError(true);
      setTimeout(() => setMathError(false), 1200);
    }
  };

  const handleNormalDismiss = async () => {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    await dismissAlarm();
    onWakeCompleted?.({ wakeUpTime: config.time });
  };

  const handleSnooze = async () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    await snoozeAlarm();
  };

  const { timeString, dateString } = useMemo(() => {
    const rawHours = currentTime.getHours();
    const minutes = currentTime.getMinutes();
    const h12 = rawHours % 12 || 12;
    const formattedMinutes = String(minutes).padStart(2, '0');

    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    const dateFormatted = `${days[currentTime.getDay()]}, ${months[currentTime.getMonth()]} ${currentTime.getDate()}`;

    return {
      timeString: `${h12}:${formattedMinutes}`,
      dateString: dateFormatted,
    };
  }, [currentTime]);

  const amberSolid = PrimitiveTokens.color.amber[400];
  const darkForest = PrimitiveTokens.color.forest[950];
  const primaryBtnStyle = {
    backgroundColor: amberSolid,
    height: primaryBtnHeight,
    borderRadius: 16,
  };
  const primaryBtnTextStyle = {
    color: darkForest,
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: isSmallPhone ? 15 : 16,
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <BlurView
        intensity={Platform.OS === 'ios' ? 45 : 75}
        tint="dark"
        style={StyleSheet.absoluteFill}
      />
      <View style={[StyleSheet.absoluteFill, styles.scrim]} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 16, 24),
            paddingBottom: Math.max(insets.bottom + 16, 24),
            paddingLeft: Math.max(insets.left, horizontalPad),
            paddingRight: Math.max(insets.right, horizontalPad),
          },
        ]}
        showsVerticalScrollIndicator={false}
        bounces={false}>
        <View style={[styles.contentWrap, { maxWidth: containerMaxWidth }]}>
          <AlarmSunOrb
            orbSize={orbSize}
            glowSize={glowSize}
            iconSize={orbIconSize}
            accentColor={amberSolid}
            iconColor={darkForest}
            pulseScale={pulseScale}
            pulseGlow={pulseGlow}
            compact={isShortScreen}
          />

          <Text
            style={[styles.subtitleText, { fontSize: isSmallPhone ? 13 : 14 }]}
            numberOfLines={1}
            adjustsFontSizeToFit>
            Wake-up alarm · {dateString}
          </Text>

          <Text
            style={[
              styles.clockDigits,
              { fontSize: clockFontSize, lineHeight: clockFontSize + 6 },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit>
            {timeString}
          </Text>

          <Text
            style={[
              styles.greetingText,
              {
                color: amberSolid,
                fontSize: isSmallPhone ? 16 : isTablet ? 20 : 18,
                marginBottom: isShortScreen ? PrimitiveTokens.space[4] : PrimitiveTokens.space[6],
              },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit>
            {greetingText}
          </Text>

          <View style={styles.actionsBlock}>
            {config.mission === 'water' ? (
              <VStack align="center" gap={isShortScreen ? 10 : 14} style={styles.fullWidth}>
                <AlarmMissionHeader
                  icon="water"
                  iconColor={PrimitiveTokens.color.sky[400]}
                  label="Drink a glass of water to stop"
                />

                <Button
                  title="I drank water"
                  onPress={handleNormalDismiss}
                  variant="primary"
                  size="lg"
                  pill={false}
                  fullWidth
                  haptic={false}
                  style={primaryBtnStyle}
                  textStyle={primaryBtnTextStyle}
                  accessibilityLabel="I drank water"
                />

                <AlarmSubActions
                  canSnooze={canSnooze}
                  snoozeMinutes={config.snoozeMinutes || 5}
                  snoozesLeft={snoozesLeft}
                  maxSnoozes={maxSnoozes}
                  onSnooze={handleSnooze}
                  onSkip={handleNormalDismiss}
                  skipLabel="Just stop"
                  buttonHeight={secondaryBtnHeight}
                  fontSize={secondaryFontSize}
                />
              </VStack>
            ) : config.mission === 'math' ? (
              <VStack align="center" gap={isShortScreen ? 10 : 14} style={styles.fullWidth}>
                <AlarmMissionHeader
                  icon="bulb"
                  iconColor={amberSolid}
                  label="Solve to stop alarm"
                />

                <View style={styles.mathBox}>
                  <Text style={[styles.mathQuestion, { fontSize: isSmallPhone ? 26 : 30 }]}>
                    {mathProblem.q} = ?
                  </Text>
                </View>

                {mathError && (
                  <Text style={styles.mathErrorText}>Wrong answer — try again</Text>
                )}

                <HStack gap={8} style={styles.fullWidth}>
                  {mathProblem.options.map((opt, idx) => (
                    <Pressable
                      key={idx}
                      onPress={() => handleMathAnswer(opt)}
                      accessibilityRole="button"
                      accessibilityLabel={`Answer ${opt}`}
                      style={({ pressed }) => [
                        styles.mathOptionPad,
                        { minHeight: secondaryBtnHeight + 2 },
                        pressed && { opacity: 0.75, backgroundColor: 'rgba(255, 255, 255, 0.18)' },
                      ]}>
                      <Text style={styles.mathOptionText}>{opt}</Text>
                    </Pressable>
                  ))}
                </HStack>

                <AlarmSubActions
                  canSnooze={canSnooze}
                  snoozeMinutes={config.snoozeMinutes || 5}
                  snoozesLeft={snoozesLeft}
                  maxSnoozes={maxSnoozes}
                  onSnooze={handleSnooze}
                  onSkip={handleNormalDismiss}
                  skipLabel="Just stop"
                  buttonHeight={secondaryBtnHeight}
                  fontSize={secondaryFontSize}
                />
              </VStack>
            ) : (
              <VStack align="center" gap={12} style={styles.fullWidth}>
                <Button
                  title="I'm awake"
                  onPress={handleNormalDismiss}
                  variant="primary"
                  size="lg"
                  pill={false}
                  fullWidth
                  haptic={false}
                  style={primaryBtnStyle}
                  textStyle={primaryBtnTextStyle}
                  accessibilityLabel="Stop alarm"
                />

                {canSnooze && (
                  <Button
                    title={`Snooze ${config.snoozeMinutes || 5} min${
                      snoozesLeft < maxSnoozes ? ` (${snoozesLeft})` : ''
                    }`}
                    onPress={handleSnooze}
                    variant="glass"
                    size="md"
                    pill={false}
                    fullWidth
                    haptic={false}
                    style={[styles.secondaryBtnFull, { height: secondaryBtnHeight }]}
                    textStyle={[styles.secondaryBtnText, { fontSize: secondaryFontSize }]}
                    accessibilityLabel={`Snooze ${config.snoozeMinutes || 5} min`}
                  />
                )}
              </VStack>
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

export function AlarmRingingModal({ onWakeCompleted }: AlarmRingingModalProps) {
  const { isRinging } = useAlarmContext();

  if (!isRinging) return null;

  return (
    <Modal visible={isRinging} animationType="fade" transparent statusBarTranslucent>
      <AlarmRingingContent onWakeCompleted={onWakeCompleted} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrim: {
    backgroundColor: 'rgba(4, 22, 14, 0.82)',
  },
  scroll: {
    flex: 1,
    width: '100%',
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  glowRing: {
    position: 'absolute',
    backgroundColor: 'rgba(251, 191, 36, 0.18)',
  },
  sunriseOrb: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtitleText: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    color: 'rgba(255, 255, 255, 0.82)',
    marginBottom: PrimitiveTokens.space[1],
    textAlign: 'center',
  },
  clockDigits: {
    fontFamily: PrimitiveTokens.font.family.extrabold,
    color: PrimitiveTokens.color.neutral[0],
    letterSpacing: -2,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
    textAlign: 'center',
  },
  greetingText: {
    fontFamily: PrimitiveTokens.font.family.bold,
    marginTop: 2,
    textAlign: 'center',
  },
  actionsBlock: {
    width: '100%',
    alignItems: 'center',
  },
  fullWidth: {
    width: '100%',
  },
  missionLine: {
    fontSize: 14,
    fontFamily: PrimitiveTokens.font.family.medium,
    color: 'rgba(255, 255, 255, 0.86)',
    textAlign: 'center',
  },
  secondaryBtn: {
    flex: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  secondaryBtnFull: {
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  secondaryBtnText: {
    color: PrimitiveTokens.color.neutral[0],
    fontFamily: PrimitiveTokens.font.family.semibold,
  },
  mathBox: {
    width: '100%',
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
  },
  mathQuestion: {
    fontFamily: PrimitiveTokens.font.family.extrabold,
    color: PrimitiveTokens.color.neutral[0],
    letterSpacing: 1,
    fontVariant: ['tabular-nums'],
  },
  mathErrorText: {
    color: PrimitiveTokens.color.rose[400],
    fontSize: 12,
    fontFamily: PrimitiveTokens.font.family.bold,
  },
  mathOptionPad: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  mathOptionText: {
    color: PrimitiveTokens.color.neutral[0],
    fontFamily: PrimitiveTokens.font.family.extrabold,
    fontSize: 18,
    fontVariant: ['tabular-nums'],
  },
});
