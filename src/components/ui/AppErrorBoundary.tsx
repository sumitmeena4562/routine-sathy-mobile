import React, { Component, type ReactNode } from 'react';
import {
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import type { ErrorBoundaryProps } from 'expo-router';
import { RoutineSathyEmblem } from './RoutineSathyEmblem';
import {
  ComponentTokens,
  PrimitiveTokens,
  SemanticDarkTokens,
  TypographyScale,
} from '@/theme/tokens.generated';

export interface AppErrorFallbackProps {
  error?: Error | null;
  onRetry: () => void | Promise<void>;
  isLoopDetected?: boolean;
}

/**
 * Branded Routine Sathy production error recovery fallback.
 * Renders safely without relying on any active React contexts, routers, or network state.
 */
export function AppErrorFallback({
  error,
  onRetry,
  isLoopDetected = false,
}: AppErrorFallbackProps) {
  React.useEffect(() => {
    if (error) {
      // Safe internal logging without user PII, tokens, or routine data
      console.error('🚨 [ROUTINE SATHY RECOVERY]', error.message || 'Unknown render error');
    }
  }, [error]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <View
        style={styles.container}
        accessible={true}
        accessibilityRole="alert"
        accessibilityLiveRegion="assertive">
        
        {/* Routine Sathy Brand Insignia */}
        <View style={styles.emblemContainer}>
          <RoutineSathyEmblem size={68} withTile={true} />
        </View>

        {/* User-facing Friendly Copy (Stack traces deliberately hidden in production) */}
        <Text style={styles.title}>Something unexpected happened</Text>
        <Text style={styles.description}>
          Routine Sathy ran into a temporary issue while displaying this screen.
          Your daily routines, streaks, and account data remain completely safe.
        </Text>

        {isLoopDetected ? (
          <View style={styles.loopWarningCard}>
            <Text style={styles.loopWarningText}>
              Repeated interruptions detected. Please close and reopen Routine Sathy if this persists.
            </Text>
          </View>
        ) : null}

        {/* Recovery Action Button */}
        <View style={styles.actionsContainer}>
          <Pressable
            onPress={onRetry}
            accessibilityRole="button"
            accessibilityLabel="Try Again"
            accessibilityHint="Attempts to re-render the screen and resume your routine flow"
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.primaryButtonPressed,
            ]}>
            <Text style={styles.primaryButtonText}>Try Again</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

export interface AppErrorBoundaryProps {
  children: ReactNode;
  fallback?: (props: { error: Error; onRetry: () => void }) => ReactNode;
}

export interface AppErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  retryCount: number;
  lastRetryTimestamp: number;
}

/**
 * Global Root React Error Boundary for Routine Sathy.
 * Catches unhandled React render and lifecycle exceptions to prevent native app crash.
 */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      retryCount: 0,
      lastRetryTimestamp: 0,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<AppErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    // Log sanitized error trace internally without user identifiers
    console.error('🚨 [APP ERROR BOUNDARY CAUGHT]', {
      name: error?.name,
      message: error?.message,
      componentStack: errorInfo?.componentStack?.slice(0, 300),
    });
  }

  handleRetry = (): void => {
    const now = Date.now();
    const isRapidRetry = now - this.state.lastRetryTimestamp < 3000;
    const newRetryCount = isRapidRetry ? this.state.retryCount + 1 : 1;

    this.setState({
      hasError: false,
      error: null,
      retryCount: newRetryCount,
      lastRetryTimestamp: now,
    });
  };

  render(): ReactNode {
    if (this.state.hasError && this.state.error) {
      if (this.props.fallback) {
        return this.props.fallback({
          error: this.state.error,
          onRetry: this.handleRetry,
        });
      }

      const isLoopDetected = this.state.retryCount >= 3;
      return (
        <AppErrorFallback
          error={this.state.error}
          onRetry={this.handleRetry}
          isLoopDetected={isLoopDetected}
        />
      );
    }

    return this.props.children;
  }
}

/**
 * Expo Router Route-Level Error Boundary Component.
 * Exported from route or layout files for automatic route error handling.
 */
export function ExpoRouterErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <AppErrorFallback error={error} onRetry={retry} />;
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: PrimitiveTokens.color.forest[950],
  },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: PrimitiveTokens.space[6],
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  emblemContainer: {
    marginBottom: PrimitiveTokens.space[6],
  },
  title: {
    fontSize: TypographyScale.h3.fontSize,
    fontFamily: TypographyScale.h3.fontFamily,
    fontWeight: '700',
    color: SemanticDarkTokens.color.text.primary,
    textAlign: 'center',
    marginBottom: PrimitiveTokens.space[3],
    letterSpacing: -0.3,
  },
  description: {
    fontSize: TypographyScale.body.fontSize,
    fontFamily: TypographyScale.body.fontFamily,
    lineHeight: 22,
    color: SemanticDarkTokens.color.text.secondary,
    textAlign: 'center',
    maxWidth: 340,
    marginBottom: PrimitiveTokens.space[6],
  },
  loopWarningCard: {
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.3)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginBottom: PrimitiveTokens.space[5],
    maxWidth: 340,
  },
  loopWarningText: {
    fontSize: TypographyScale.captionSm.fontSize,
    fontFamily: TypographyScale.captionSm.fontFamily,
    color: PrimitiveTokens.color.amber[400],
    textAlign: 'center',
    lineHeight: 18,
  },
  actionsContainer: {
    width: '100%',
    alignItems: 'center',
  },
  primaryButton: {
    backgroundColor: SemanticDarkTokens.color.action.primary.bg,
    height: ComponentTokens.button.heightLg,
    minWidth: 200,
    paddingHorizontal: PrimitiveTokens.space[8],
    borderRadius: ComponentTokens.button.heightLg / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonPressed: {
    backgroundColor: SemanticDarkTokens.color.action.primary.pressed,
    opacity: 0.9,
  },
  primaryButtonText: {
    fontSize: TypographyScale.bodyStrong.fontSize,
    fontFamily: TypographyScale.bodyStrong.fontFamily,
    fontWeight: '700',
    color: SemanticDarkTokens.color.action.primary.fg,
  },
});
