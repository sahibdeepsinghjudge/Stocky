import { Linking, Platform, Share } from 'react-native';

import { notify } from '@/lib/confirm';
import { haptic } from '@/lib/haptics';

// Sharing, WhatsApp first: in Indian homes lists and invites travel on WhatsApp.
// Every helper resolves to whether something was (probably) sent, and never throws.

type Nav = Navigator & { share?: (data: { text?: string; title?: string }) => Promise<void> };

async function copyOnWeb(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    haptic.success();
    notify('Copied', `${what} is copied. Paste it into WhatsApp or anywhere else.`);
    return true;
  } catch {
    notify("Couldn't copy", text);
    return false;
  }
}

/** The system share sheet (or, on a desktop browser, the clipboard). */
export async function shareText(text: string, what = 'The message'): Promise<boolean> {
  if (Platform.OS === 'web') {
    const nav = navigator as Nav;
    if (nav.share) {
      try {
        await nav.share({ text });
        return true;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return false;
      }
    }
    return copyOnWeb(text, what);
  }
  try {
    const result = await Share.share({ message: text });
    const sent = result.action === Share.sharedAction;
    if (sent) haptic.success();
    return sent;
  } catch {
    haptic.error();
    return false;
  }
}

/** Opens WhatsApp with the message ready to send; falls back to the share sheet. */
export async function shareOnWhatsApp(text: string): Promise<boolean> {
  const encoded = encodeURIComponent(text);
  if (Platform.OS === 'web') {
    // wa.me opens the WhatsApp app on phones and WhatsApp Web on computers.
    window.open(`https://wa.me/?text=${encoded}`, '_blank', 'noopener');
    return true;
  }
  try {
    await Linking.openURL(`whatsapp://send?text=${encoded}`);
    haptic.success();
    return true;
  } catch {
    // WhatsApp isn't installed (or can't be opened): any other app will do.
    return shareText(text);
  }
}

/** Copies on web; elsewhere opens the share sheet, which has its own Copy. */
export async function copyText(text: string, what = 'The link'): Promise<boolean> {
  if (Platform.OS === 'web') return copyOnWeb(text, what);
  return shareText(text, what);
}
