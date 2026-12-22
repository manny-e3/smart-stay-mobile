import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// Persists the guest session token so a signed-in guest stays signed in across app restarts.
const SESSION_KEY = 'smartstay_guest_session_token';

export const sessionStore = {
  async save(token: string): Promise<void> {
    try {
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') localStorage.setItem(SESSION_KEY, token);
        return;
      }
      await SecureStore.setItemAsync(SESSION_KEY, token);
    } catch (err) {
      console.warn('Failed to persist session token:', err);
    }
  },

  async load(): Promise<string | null> {
    try {
      if (Platform.OS === 'web') {
        return typeof localStorage !== 'undefined' ? localStorage.getItem(SESSION_KEY) : null;
      }
      return await SecureStore.getItemAsync(SESSION_KEY);
    } catch {
      return null;
    }
  },

  async clear(): Promise<void> {
    try {
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') localStorage.removeItem(SESSION_KEY);
        return;
      }
      await SecureStore.deleteItemAsync(SESSION_KEY);
    } catch {
      // ignore
    }
  },
};
