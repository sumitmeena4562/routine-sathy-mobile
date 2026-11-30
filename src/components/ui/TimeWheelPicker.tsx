import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';

import { PrimitiveTokens } from '@/theme/tokens.generated';
import { ScaledText as Text } from './Text';

export interface TimeWheelPickerProps {
  items: string[];
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  width: number;
  visibleRows?: number;
  itemHeight?: number;
  isPeriod?: boolean;
  circular?: boolean;
  mutedColor: string;
  dimColor?: string;
  selectedColor: string;
  accessibilityLabel: string;
  showSelectionBand?: boolean;
  selectionBandColor?: string;
  selectionBandBorderColor?: string;
}

/**
 * Shared snap-scrolling circular time wheel picker.
 * Extracted from WakePickerModal and AlarmSetupModal to eliminate duplicate logic.
 */
export const TimeWheelPicker = memo(function TimeWheelPicker({
  items,
  selectedIndex,
  onSelectIndex,
  width,
  visibleRows = 3,
  itemHeight = 40,
  isPeriod = false,
  circular = false,
  mutedColor,
  dimColor,
  selectedColor,
  accessibilityLabel,
  showSelectionBand = true,
  selectionBandColor,
  selectionBandBorderColor,
}: TimeWheelPickerProps) {
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const isDraggingRef = useRef(false);
  const baseCount = items.length;
  const sideRows = Math.floor(visibleRows / 2);
  const wheelHeight = itemHeight * visibleRows;

  // Render wrap items on each end so wheels never show blank edges
  const wrapCount = circular && baseCount > sideRows ? sideRows : 0;
  const renderedItems = useMemo(
    () =>
      wrapCount > 0
        ? [...items.slice(baseCount - wrapCount), ...items, ...items.slice(0, wrapCount)]
        : items,
    [wrapCount, baseCount, items]
  );
  const leadOffset = wrapCount;
  const lastHapticIdxRef = useRef<number>(leadOffset + selectedIndex);

  const [scrollPosition, setScrollPosition] = useState<number>(0);

  useEffect(() => {
    if (!isDraggingRef.current) {
      lastHapticIdxRef.current = leadOffset + selectedIndex;
      scrollRef.current?.scrollTo({
        y: (leadOffset + selectedIndex) * itemHeight,
        animated: false,
      });
      setScrollPosition((leadOffset + selectedIndex) * itemHeight);
    }
  }, [selectedIndex, leadOffset, itemHeight]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!isDraggingRef.current) return;
      const rawIdx = Math.max(
        0,
        Math.min(
          renderedItems.length - 1,
          Math.round(e.nativeEvent.contentOffset.y / itemHeight)
        )
      );
      if (rawIdx !== lastHapticIdxRef.current) {
        lastHapticIdxRef.current = rawIdx;
        if (Platform.OS !== 'web') {
          Haptics.selectionAsync().catch(() => {});
        }
      }
      setScrollPosition(e.nativeEvent.contentOffset.y);
    },
    [renderedItems.length, itemHeight]
  );

  const commitOffset = useCallback(
    (offsetY: number) => {
      const rawIdx = Math.max(
        0,
        Math.min(renderedItems.length - 1, Math.round(offsetY / itemHeight))
      );
      let logicalIdx = rawIdx;
      if (wrapCount > 0) {
        if (rawIdx < wrapCount) {
          logicalIdx = baseCount - wrapCount + rawIdx;
          lastHapticIdxRef.current = leadOffset + logicalIdx;
          scrollRef.current?.scrollTo({
            y: (leadOffset + logicalIdx) * itemHeight,
            animated: false,
          });
        } else if (rawIdx >= wrapCount + baseCount) {
          logicalIdx = rawIdx - wrapCount - baseCount;
          lastHapticIdxRef.current = leadOffset + logicalIdx;
          scrollRef.current?.scrollTo({
            y: (leadOffset + logicalIdx) * itemHeight,
            animated: false,
          });
        } else {
          logicalIdx = rawIdx - wrapCount;
        }
      }
      if (logicalIdx !== selectedIndex) {
        onSelectIndex(logicalIdx);
      }
    },
    [renderedItems.length, wrapCount, baseCount, leadOffset, itemHeight, selectedIndex, onSelectIndex]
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
      style={{ height: wheelHeight, width }}
      showsVerticalScrollIndicator={false}
      snapToInterval={itemHeight}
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
      <View style={{ height: itemHeight * sideRows }} />
      {renderedItems.map((item, rawIdx) => {
        const logicalIdx =
          wrapCount > 0
            ? (rawIdx - wrapCount + baseCount) % baseCount
            : rawIdx;
        const isSelected = logicalIdx === selectedIndex;
        const rawDist = Math.abs(logicalIdx - selectedIndex);
        const distance = wrapCount > 0 ? Math.min(rawDist, baseCount - rawDist) : rawDist;
        const textColor = isSelected
          ? selectedColor
          : dimColor && distance > 1
            ? dimColor
            : mutedColor;

        return (
          <Pressable
            key={`${item}-${rawIdx}`}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            onPress={() => {
              if (Platform.OS !== 'web' && !isSelected) {
                Haptics.selectionAsync().catch(() => {});
              }
              scrollRef.current?.scrollTo({ y: rawIdx * itemHeight, animated: true });
              onSelectIndex(logicalIdx);
            }}
            style={[styles.wheelItem, { height: itemHeight }]}>
            <Text
              style={[
                isPeriod ? styles.wheelPeriodText : styles.wheelDigitText,
                isSelected &&
                  (isPeriod ? styles.wheelPeriodTextSelected : styles.wheelDigitTextSelected),
                { color: textColor },
              ]}>
              {item}
            </Text>
          </Pressable>
        );
      })}
      <View style={{ height: itemHeight * sideRows }} />
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  wheelContent: {
    alignItems: 'center',
  },
  wheelItem: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelDigitText: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 19,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  wheelDigitTextSelected: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: 27,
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
});
