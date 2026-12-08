import React, { useEffect } from 'react';
import {
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { ScaledText as Text } from './Text';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/hooks/use-theme';
import {
  PrimitiveTokens,
  TypographyScale,
} from '@/theme/tokens.generated';

export type TabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>
>[0];

export type FloatingTabBarProps = TabBarProps & {
  navigation?: any;
  style?: StyleProp<ViewStyle>;
  capsuleWidth?: number;
};

const CAPSULE_HEIGHT = 52;
const CAPSULE_PAD_H = 4;

export interface FloatingTabBarMetrics {
  availableWidth: number;
  isSmallPhone: boolean;
  isLargePhone: boolean;
  isTablet: boolean;
  capsuleHeight: number;
  capsulePad: number;
  bottomOffset: number;
  topEdgeFromBottom: number;
}

/**
 * Single source of truth for floating tab bar geometry across screens and overlays.
 */
export function getFloatingTabBarMetrics(
  windowWidth: number,
  insets: { left: number; right: number; bottom: number }
): FloatingTabBarMetrics {
  const availableWidth = Math.max(260, windowWidth - insets.left - insets.right);
  const isSmallPhone = availableWidth < 360;
  const isLargePhone = availableWidth >= 430 && availableWidth < 768;
  const isTablet = availableWidth >= 768;

  const capsuleHeight = isSmallPhone ? 48 : isTablet ? 58 : isLargePhone ? 54 : CAPSULE_HEIGHT;
  const capsulePad = isTablet || isLargePhone ? 5 : CAPSULE_PAD_H;
  const bottomOffset =
    Math.max(insets.bottom, 10) + (Platform.OS === 'ios' ? 6 : 10);

  return {
    availableWidth,
    isSmallPhone,
    isLargePhone,
    isTablet,
    capsuleHeight,
    capsulePad,
    bottomOffset,
    topEdgeFromBottom: bottomOffset + capsuleHeight,
  };
}

function getDefaultIconName(
  routeName: string,
  isFocused: boolean
): keyof typeof Ionicons.glyphMap {
  switch (routeName) {
    case 'today':
      return isFocused ? 'sunny' : 'sunny-outline';
    case 'stats':
      return isFocused ? 'stats-chart' : 'stats-chart-outline';
    case 'profile':
      return isFocused ? 'person' : 'person-outline';
    default:
      return isFocused ? 'ellipse' : 'ellipse-outline';
  }
}

interface TabItemProps {
  route: TabBarProps['state']['routes'][0];
  isFocused: boolean;
  options: TabBarProps['descriptors'][string]['options'];
  onPress: () => void;
  onLongPress: () => void;
  activeColor: string;
  inactiveColor: string;
  iconSize: number;
  labelFontSize: number;
  itemGap: number;
}

function TabItem({
  route,
  isFocused,
  options,
  onPress,
  onLongPress,
  activeColor,
  inactiveColor,
  iconSize,
  labelFontSize,
  itemGap,
}: TabItemProps) {
  const iconScale = useSharedValue(1);

  // Gentle micro-bounce when tab becomes active
  useEffect(() => {
    if (isFocused) {
      iconScale.value = withSequence(
        withTiming(1.16, { duration: 110 }),
        withSpring(1, { damping: 14, stiffness: 220 })
      );
    } else {
      iconScale.value = withTiming(1, { duration: 120 });
    }
  }, [isFocused, iconScale]);

  const animatedIconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: iconScale.value }],
  }));

  const label =
    options.tabBarLabel !== undefined
      ? typeof options.tabBarLabel === 'string'
        ? options.tabBarLabel
        : options.title || route.name
      : options.title !== undefined
      ? options.title
      : route.name;

  const iconName = getDefaultIconName(route.name, isFocused);
  const color = isFocused ? activeColor : inactiveColor;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={isFocused ? { selected: true } : {}}
      accessibilityLabel={options.tabBarAccessibilityLabel || `${label} Tab`}
      testID={`tab-${route.name}`}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.tabItem,
        {
          transform: [{ scale: pressed ? 0.94 : 1 }],
          opacity: pressed ? 0.85 : 1,
        },
      ]}>
      <View style={[styles.tabItemInner, { gap: itemGap }]}>
        <Animated.View style={animatedIconStyle}>
          {options.tabBarIcon ? (
            options.tabBarIcon({
              focused: isFocused,
              color,
              size: iconSize,
            })
          ) : (
            <Ionicons name={iconName} size={iconSize} color={color} />
          )}
        </Animated.View>
        <Text
          maxFontSizeMultiplier={1.2}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          style={[
            styles.tabLabel,
            {
              color,
              fontSize: labelFontSize,
              fontFamily: isFocused
                ? PrimitiveTokens.font.family.bold
                : PrimitiveTokens.font.family.semibold,
              opacity: isFocused ? 1 : 0.92,
            },
          ]}
          numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

export function FloatingTabBar({
  state,
  descriptors,
  navigation,
  emitter,
  navigateToTab,
  style,
  capsuleWidth: customCapsuleWidth,
}: FloatingTabBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();

  const {
    availableWidth,
    isSmallPhone,
    isLargePhone,
    isTablet,
    capsuleHeight,
    capsulePad,
    bottomOffset,
  } = getFloatingTabBarMetrics(windowWidth, insets);
  const iconSize = isSmallPhone ? 15 : isTablet ? 19 : isLargePhone ? 18 : 17;
  const labelFontSize = isSmallPhone
    ? 11
    : isTablet
      ? 13
      : isLargePhone
        ? 12.5
        : TypographyScale.caption.fontSize;
  const itemGap = isSmallPhone ? 4 : isTablet ? 8 : 6;

  const capsuleWidth =
    customCapsuleWidth ??
    (isTablet
      ? Math.min(availableWidth - 64, 420)
      : isLargePhone
        ? Math.min(availableWidth - 40, 388)
        : isSmallPhone
          ? Math.max(260, availableWidth - 24)
          : Math.min(availableWidth - 36, 356));

  // Total horizontal space available for tabs inside the capsule
  const innerWidth = Math.max(0, capsuleWidth - capsulePad * 2);
  const routeCount = Math.max(state.routes.length, 1);
  const tabWidth = innerWidth / routeCount;

  // Horizontal translation shared value for active pill indicator
  const translateX = useSharedValue(state.index * tabWidth);

  useEffect(() => {
    if (tabWidth > 0) {
      translateX.value = withSpring(state.index * tabWidth, {
        damping: 20,
        stiffness: 200,
        mass: 0.7,
      });
    }
  }, [state.index, tabWidth, translateX]);

  const activeIconColor = theme.isDark
    ? PrimitiveTokens.color.fern.accent
    : PrimitiveTokens.color.forest[700];

  const inactiveIconColor = theme.isDark
    ? 'rgba(242, 248, 244, 0.78)'
    : theme.colors.textSecondary;

  const activeBg = theme.isDark
    ? 'rgba(74, 222, 128, 0.18)'
    : PrimitiveTokens.color.fern[50];

  const activeBorder = theme.isDark
    ? 'rgba(74, 222, 128, 0.45)'
    : PrimitiveTokens.color.fern[300];

  const pillAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
    width: tabWidth,
  }));

  const webBackdropStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(20px) saturate(180%)',
          WebkitBackdropFilter: 'blur(20px) saturate(180%)',
        } as any)
      : {};

  return (
    <View
      style={[
        styles.floatingWrapper,
        {
          bottom: bottomOffset,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
        style,
      ]}
      pointerEvents="box-none">
      <View
        style={[
          styles.capsule,
          webBackdropStyle,
          {
            width: capsuleWidth,
            height: capsuleHeight,
            backgroundColor: theme.isDark
              ? 'rgba(20, 49, 37, 0.97)'
              : 'rgba(255, 255, 255, 0.98)',
            borderColor: theme.isDark
              ? 'rgba(91, 219, 139, 0.28)'
              : 'rgba(19, 107, 71, 0.16)',
            shadowOpacity: theme.isDark ? 0.48 : 0.14,
          },
        ]}>
        {/* Native Blur Layer (iOS) */}
        {Platform.OS === 'ios' && (
          <BlurView
            intensity={28}
            tint={theme.isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
        )}

        {/* Sliding Active Pill Background (Reanimated 120fps Glide) */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pillIndicator,
            {
              left: capsulePad,
              top: capsulePad,
              bottom: capsulePad,
              backgroundColor: activeBg,
              borderColor: activeBorder,
            },
            pillAnimatedStyle,
          ]}
        />

        {/* Stable Tab Items Row */}
        <View
          style={[
            styles.tabsRow,
            { paddingHorizontal: capsulePad, paddingVertical: capsulePad },
          ]}>
          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const isFocused = state.index === index;

            const onPress = () => {
              if (navigation) {
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });

                if (!isFocused && !event?.defaultPrevented) {
                  navigation.navigate(route.name);
                }
              } else if (navigateToTab) {
                const event = emitter?.emit?.({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!isFocused && !event?.defaultPrevented) {
                  navigateToTab(route.key);
                }
              }
            };

            const onLongPress = () => {
              if (navigation) {
                navigation.emit({
                  type: 'tabLongPress',
                  target: route.key,
                });
              } else if (emitter) {
                emitter.emit?.({
                  type: 'tabLongPress',
                  target: route.key,
                });
              }
            };

            return (
              <TabItem
                key={route.key}
                route={route}
                isFocused={isFocused}
                options={options}
                onPress={onPress}
                onLongPress={onLongPress}
                activeColor={activeIconColor}
                inactiveColor={inactiveIconColor}
                iconSize={iconSize}
                labelFontSize={labelFontSize}
                itemGap={itemGap}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  floatingWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 100,
  },
  capsule: {
    height: CAPSULE_HEIGHT,
    borderRadius: PrimitiveTokens.radius.full,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 18,
    elevation: 12,
  },
  pillIndicator: {
    position: 'absolute',
    borderRadius: PrimitiveTokens.radius.full,
    borderWidth: 1,
    zIndex: 1,
  },
  tabsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: CAPSULE_PAD_H,
    paddingVertical: CAPSULE_PAD_H,
    zIndex: 2,
  },
  tabItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabItemInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: PrimitiveTokens.space['1_5'],
    paddingHorizontal: PrimitiveTokens.space[1],
  },
  tabLabel: {
    fontSize: TypographyScale.caption.fontSize,
    lineHeight: 16,
    letterSpacing: -0.2,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
