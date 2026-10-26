import { Alert, Platform } from 'react-native';

// React Native's Alert does nothing on web, so every confirmation goes through here:
// a native alert on phones, the browser's confirm/alert dialog on web.

type ConfirmOptions = {
  title: string;
  message?: string;
  /** Label of the go-ahead button (phones). */
  confirm: string;
  cancel?: string;
  destructive?: boolean;
};

/** Resolves true when the person confirms. */
export function confirmDialog({ title, message, confirm, cancel = 'Cancel', destructive }: ConfirmOptions): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(window.confirm(message ? `${title}\n\n${message}` : title));
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: cancel, style: 'cancel', onPress: () => resolve(false) },
      { text: confirm, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ]);
  });
}

/** A simple message with an OK button. */
export function notify(title: string, message?: string) {
  if (Platform.OS === 'web') {
    window.alert(message ? `${title}\n\n${message}` : title);
    return;
  }
  Alert.alert(title, message);
}
