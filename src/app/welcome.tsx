import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { triggerHaptic } from '@/utils/haptics';
import { openLegalUrl, LEGAL_URLS } from '@/utils/legal';

import {
  BrandLandscapeIllustration,
} from '@/components/illustrations';
import { RoutineSathyEmblem } from '@/components/ui';
import {
  ComponentTokens,
  PrimitiveTokens,
  SemanticDarkTokens,
  TypographyScale,
} from '@/theme/tokens.generated';

export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  // Multi-device responsive metrics
  const isCompact = windowHeight < 720 || windowWidth < 380;
  const isTablet = windowWidth >= 768;

  const containerMaxWidth = isTablet ? 480 : 380;
  const horizontalPadding = isTablet ? 32 : isCompact ? 20 : 24;
  const emblemSize = isCompact ? 72 : isTablet ? 92 : 80;
  const buttonHeight = isCompact ? 44 : ComponentTokens.button.heightMd;

  return (
    <View style={[styles.root, { backgroundColor: PrimitiveTokens.color.forest[950] }]}>
      <StatusBar style="light" />

      {/* 1. Signature Brand Landscape Background Canvas */}
      <BrandLandscapeIllustration animated />

      {/* 2. Scrollable Content Area */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        bounces={false}
        contentContainerStyle={[
          styles.scrollContainer,
          {
            paddingTop: Math.max(insets.top + (isCompact ? 16 : 28), 36),
            paddingBottom: Math.max(insets.bottom + 16, 28),
            paddingLeft: insets.left + horizontalPadding,
            paddingRight: insets.right + horizontalPadding,
          },
        ]}>
        <View style={[styles.contentWrapper, { maxWidth: containerMaxWidth }]}>
          {/* Hero Brand Identity Section */}
          <View style={styles.heroSection}>
            <View style={styles.emblemContainer}>
              <RoutineSathyEmblem size={emblemSize} withTile={true} />
            </View>

            <Text
              style={[
                styles.brandTitle,
                isCompact && styles.brandTitleCompact,
                isTablet && styles.brandTitleTablet,
              ]}>
              Routine Sathy
            </Text>

            <Text
              style={[
                styles.brandTagline,
                isCompact && styles.brandTaglineCompact,
              ]}>
              Small steps. Big changes.
            </Text>

            <Text
              style={[
                styles.heroDescription,
                isCompact && styles.heroDescriptionCompact,
              ]}>
              Wake up early, drink water, get your work done.
            </Text>
          </View>

          {/* Authentication Actions Gateway */}
          <View style={styles.actionsSection}>
            {/* Sign up with Email */}
            <Pressable
              onPress={() => router.push('/signup')}
              accessibilityRole="button"
              accessibilityLabel="Sign up with Email"
              style={({ pressed }) => [
                styles.emailButton,
                { height: buttonHeight, borderRadius: buttonHeight / 2 },
                pressed && styles.buttonPressed,
              ]}>
              <Ionicons
                name="mail-outline"
                size={18}
                color={SemanticDarkTokens.color.action.primary.fg}
                style={styles.buttonIcon}
              />
              <Text style={styles.emailButtonText}>Sign up with Email</Text>
            </Pressable>

            {/* Existing User Login Link */}
            <View style={styles.loginRow}>
              <Text style={styles.loginPrompt}>Already have an account? </Text>
              <Pressable
                onPress={() => router.push('/login')}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Log In">
                <Text style={styles.loginLink}>Log In</Text>
              </Pressable>
            </View>
          </View>

          {/* Legal Footer in Clean Protected Container */}
          <View style={styles.legalContainer}>
            <Text style={styles.legalText}>
              By continuing, you agree to our{' '}
              <Text
                style={styles.legalLink}
                onPress={() => {
                  triggerHaptic('selection');
                  openLegalUrl(LEGAL_URLS.termsOfService);
                }}
                accessibilityRole="link"
                accessibilityLabel="Terms of Service"
                accessibilityHint="Opens Terms of Service in browser">
                Terms of Service
              </Text>{' '}
              and{' '}
              <Text
                style={styles.legalLink}
                onPress={() => {
                  triggerHaptic('selection');
                  openLegalUrl(LEGAL_URLS.privacyPolicy);
                }}
                accessibilityRole="link"
                accessibilityLabel="Privacy Policy"
                accessibilityHint="Opens Privacy Policy in browser">
                Privacy Policy
              </Text>
              .
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  scrollContainer: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 10,
  },
  contentWrapper: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'space-between',
    flex: 1,
  },
  heroSection: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: PrimitiveTokens.space[2],
    marginBottom: PrimitiveTokens.space[6],
  },
  emblemContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: PrimitiveTokens.space[5],
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 8,
  },
  brandTitle: {
    fontFamily: TypographyScale.h1.fontFamily,
    fontSize: TypographyScale.h1.fontSize,
    fontWeight: TypographyScale.h1.fontWeight,
    letterSpacing: TypographyScale.h1.letterSpacing,
    lineHeight: TypographyScale.h1.lineHeight,
    textAlign: 'center',
    color: SemanticDarkTokens.color.text.primary,
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  brandTitleCompact: {
    fontFamily: TypographyScale.h2.fontFamily,
    fontSize: TypographyScale.h2.fontSize,
    letterSpacing: -0.5,
  },
  brandTitleTablet: {
    fontFamily: TypographyScale.h1.fontFamily,
    fontSize: 34,
    letterSpacing: -0.8,
  },
  brandTagline: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: TypographyScale.body.fontSize,
    fontWeight: '600',
    marginTop: 6,
    letterSpacing: -0.2,
    textAlign: 'center',
    color: ComponentTokens.brandLandscape.brandMint,
  },
  brandTaglineCompact: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: TypographyScale.bodySm.fontSize,
    marginTop: 4,
  },
  heroDescription: {
    fontFamily: TypographyScale.body.fontFamily,
    fontSize: TypographyScale.bodySm.fontSize,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: PrimitiveTokens.space[2],
    maxWidth: 320,
    letterSpacing: -0.1,
    color: SemanticDarkTokens.color.text.secondary,
    textShadowColor: 'rgba(0, 0, 0, 0.25)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  heroDescriptionCompact: {
    fontFamily: TypographyScale.bodySm.fontFamily,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 6,
    maxWidth: 290,
  },
  actionsSection: {
    width: '100%',
    maxWidth: 320,
    alignItems: 'center',
    gap: 10,
  },
  buttonPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.985 }],
  },
  emailButton: {
    width: '100%',
    backgroundColor: SemanticDarkTokens.color.action.primary.bg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.20,
    shadowRadius: 6,
    elevation: 3,
  },
  emailButtonText: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontSize: 14.5,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: SemanticDarkTokens.color.action.primary.fg,
  },
  buttonIcon: {
    marginRight: PrimitiveTokens.space[2],
  },
  loginRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  loginPrompt: {
    fontFamily: PrimitiveTokens.font.family.regular,
    fontSize: TypographyScale.bodySm.fontSize,
    color: SemanticDarkTokens.color.text.secondary,
  },
  loginLink: {
    fontFamily: PrimitiveTokens.font.family.bold,
    fontSize: TypographyScale.bodySm.fontSize,
    fontWeight: '700',
    color: PrimitiveTokens.color.amber[400],
    textDecorationLine: 'underline',
  },
  legalContainer: {
    maxWidth: 320,
    marginTop: 14,
    paddingHorizontal: PrimitiveTokens.space[3],
    alignItems: 'center',
    justifyContent: 'center',
  },
  legalText: {
    fontFamily: PrimitiveTokens.font.family.regular,
    fontSize: TypographyScale.captionSm.fontSize,
    lineHeight: 18,
    textAlign: 'center',
    color: 'rgba(207, 227, 214, 0.70)',
  },
  legalLink: {
    fontFamily: PrimitiveTokens.font.family.semibold,
    fontWeight: '600',
    color: ComponentTokens.brandLandscape.trail,
    textDecorationLine: 'underline',
  },
});
