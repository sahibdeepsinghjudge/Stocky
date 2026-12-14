import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

// Claude connector link: lets Claude read and update this home's pantry through the
// stocky-mcp Edge Function. The token is part of the link and is shown once, when it's made.

/** Web only for now; the Android app gets it with the Play Store release. */
export const connectorSupported = Platform.OS === 'web';

export type ConnectorLink = { created_at: string; last_used_at: string | null };

export const connectorUrl = (token: string) => `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/stocky-mcp/${token}`;

/** Your current link's dates, or null if you don't have one. */
export async function getConnectorLink(): Promise<ConnectorLink | null> {
  const { data, error } = await supabase.from('connector_tokens').select('created_at, last_used_at').order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return data;
}

/** Makes a new link (any old one stops working) and returns it. */
export async function makeConnectorLink(): Promise<string> {
  const { data, error } = await supabase.rpc('reset_connector_token');
  if (error) throw error;
  return connectorUrl(data as string);
}

export async function turnOffConnector(userId: string): Promise<void> {
  const { error } = await supabase.from('connector_tokens').delete().eq('user_id', userId);
  if (error) throw error;
}

/** Copies text on web. Returns false where the browser refuses (the link is selectable too). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
