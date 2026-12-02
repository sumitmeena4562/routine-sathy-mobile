import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { ScaledText as Text } from '@/components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from '@/components/ui';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/use-theme';
import { PrimitiveTokens } from '@/theme/tokens.generated';

export interface TodayHeaderProps {
  formattedDate: string;
  greeting: string;
  firstName: string;
  isTablet: boolean;
  isSmallPhone: boolean;
  containerMaxWidth: number;
  horizontalPadding: number;
  insets: ReturnType<typeof useSafeAreaInsets>;
  onProfilePress: () => void;
}

export function TodayHeader({
  formattedDate,
  greeting,
  firstName,
  isTablet,
  isSmallPhone,
  containerMaxWidth,
  horizontalPadding,
  insets,
  onProfilePress,
}: TodayHeaderProps) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.headerBar,
        {
          backgroundColor: theme.colors.background,
          paddingTop: insets.top + (Platform.OS === 'android' ? 12 : 8),
          paddingLeft: insets.left + horizontalPadding,
          paddingRight: insets.right + horizontalPadding,
        },
      ]}>
      <View style={[styles.headerBarInner, { maxWidth: containerMaxWidth }]}>
        <View style={styles.headerTitleCol}>
          <Text
            style={[
              styles.dateSub,
              {
                color: theme.isDark
                  ? theme.colors.success
                  : PrimitiveTokens.color.forest[600],
              },
            ]}>
            {formattedDate.toUpperCase()}
          </Text>
          <Text
            style={[
              styles.title,
              {
                color: theme.colors.text,
                fontSize: isTablet ? 28 : isSmallPhone ? 22 : 24,
                lineHeight: isTablet ? 34 : isSmallPhone ? 28 : 30,
              },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit>
            {greeting}, {firstName}
          </Text>
        </View>

        <IconButton
          onPress={onProfilePress}
          variant="outline"
          size="md"
          shape="circle"
          accessibilityLabel="Settings"
          style={{
            width: 44,
            height: 44,
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
          }}
          icon={<Ionicons name="settings-outline" size={20} color={theme.colors.text} />}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headerBar: {
    zIndex: 10,
    paddingBottom: PrimitiveTokens.space[2],
  },
  headerBarInner: {
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitleCol: {
    flex: 1,
    paddingRight: PrimitiveTokens.space[3],
  },
  dateSub: {
    fontSize: 12,
    fontFamily: PrimitiveTokens.font.family.bold,
    lineHeight: 16,
    letterSpacing: 1.0,
    textTransform: 'uppercase',
  },
  title: {
    fontFamily: PrimitiveTokens.font.family.extrabold,
    letterSpacing: -0.5,
    marginTop: PrimitiveTokens.space['0_5'],
  },
});
