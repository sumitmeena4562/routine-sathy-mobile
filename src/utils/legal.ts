import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

export const LEGAL_URLS = {
  privacyPolicy: 'https://routine-sathy-web.vercel.app/privacy',
  termsOfService: 'https://routine-sathy-web.vercel.app/terms',
} as const;

/**
 * Safely opens legal policy URLs using Expo WebBrowser in an in-app browser sheet
 * (Chrome Custom Tabs on Android / SFSafariViewController on iOS),
 * with graceful fallback to system Linking.openURL.
 */
export async function openLegalUrl(url: string): Promise<void> {
  try {
    await WebBrowser.openBrowserAsync(url, {
      presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
    });
  } catch {
    try {
      await Linking.openURL(url);
    } catch {
      // Graceful fallback: fail silently without crashing if neither browser nor link handler is available
    }
  }
}
