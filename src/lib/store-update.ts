import * as Application from 'expo-application';
import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { LINKS } from '@/constants/links';

// "A new version is on the Play Store" without any new native code (so it ships over the air):
// the installed build's version code comes from expo-application (already compiled into the app
// via expo-notifications), and the latest release is a small JSON file on our website:
//   website/version.json → { "android": { "version": "1.0.3", "versionCode": 9 } }
// Bump it after each Play release goes live. If the file is missing or the phone is offline,
// nothing is shown.

export type StoreUpdate = { version: string };

type Latest = { android?: { version?: string; versionCode?: number } };

let checked: Promise<StoreUpdate | null> | null = null;

async function check(): Promise<StoreUpdate | null> {
  if (Platform.OS !== 'android') return null;
  const installed = Number(Application.nativeBuildVersion);
  if (!installed) return null; // Dev clients and Expo Go don't have a real version code.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${LINKS.latestVersion}?t=${Date.now()}`, { signal: controller.signal, headers: { 'Cache-Control': 'no-cache' } });
    if (!res.ok) return null;
    const latest = ((await res.json()) as Latest).android;
    if (!latest?.versionCode || latest.versionCode <= installed) return null;
    return { version: latest.version ?? 'A new version' };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** The newer Play Store release, if there is one (checked once per app launch). */
export function useStoreUpdate(): StoreUpdate | null {
  const [update, setUpdate] = useState<StoreUpdate | null>(null);
  useEffect(() => {
    let live = true;
    (checked ??= check()).then((u) => {
      if (live) setUpdate(u);
    });
    return () => {
      live = false;
    };
  }, []);
  return update;
}

export function openStoreListing() {
  Linking.openURL(LINKS.playStoreApp).catch(() => Linking.openURL(LINKS.playStoreWeb).catch(() => {}));
}
