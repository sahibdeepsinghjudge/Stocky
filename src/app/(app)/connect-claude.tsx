import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Button } from '@/components/button';
import { Mascot } from '@/components/mascot';
import { Screen } from '@/components/screen';
import { Motion } from '@/constants/motion';
import { Radius } from '@/constants/theme';
import { confirmDialog, notify } from '@/lib/confirm';
import { type ConnectorLink, connectorSupported, copyText, getConnectorLink, makeConnectorLink, turnOffConnector } from '@/lib/connector';
import { haptic } from '@/lib/haptics';
import { friendlyError } from '@/lib/supabase';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Connect Claude: make the link that lets Claude see and update this home's pantry.
 * The link holds a secret, so it's shown once, right after it's made. After that this screen
 * only says when it was made and last used, and offers a new link or turning it off.
 */
export default function ConnectClaudeSheet() {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { household, session } = useSession();
  const [link, setLink] = useState<ConnectorLink | null | undefined>(undefined);
  const [fresh, setFresh] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!connectorSupported) return;
    getConnectorLink()
      .then(setLink)
      .catch(() => setLink(null));
  }, []);

  if (!household || !session) return null;

  if (!connectorSupported) {
    return (
      <Screen sheet header={<View style={{ height: 20 }} />}>
        <View style={styles.hero}>
          <Mascot size={88} mood="thinking" fill={0.6} tile />
          <Text style={[Type.largeTitle, { textAlign: 'center' }]}>Connect Claude</Text>
          <Text style={[Type.callout, { textAlign: 'center' }]}>For now, open Stocky on the web to connect Claude.</Text>
        </View>
      </Screen>
    );
  }

  const make = async () => {
    if (link) {
      const ok = await confirmDialog({
        title: 'Make a new link?',
        message: 'The link you have now stops working. You will need to paste the new one into Claude.',
        confirm: 'Make new link',
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const url = await makeConnectorLink();
      setFresh(url);
      setCopied(false);
      setLink({ created_at: new Date().toISOString(), last_used_at: null });
      haptic.success();
    } catch (e) {
      haptic.error();
      notify("Couldn't make a link", friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    const ok = await confirmDialog({
      title: 'Turn off Claude?',
      message: 'Claude stops seeing your pantry straight away. You can connect again later with a new link.',
      confirm: 'Turn off',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await turnOffConnector(session.user.id);
      setLink(null);
      setFresh(null);
      haptic.success();
    } catch (e) {
      notify("Couldn't turn it off", friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!fresh) return;
    const ok = await copyText(fresh);
    if (ok) {
      haptic.tap();
      setCopied(true);
    } else {
      notify("Couldn't copy", 'Select the link and copy it yourself.');
    }
  };

  const footer =
    link === undefined ? null : link ? (
      <>
        <Button title="Make a new link" variant={fresh ? 'secondary' : 'primary'} onPress={make} loading={busy && !fresh} />
        <Button title="Turn off" variant="plain" onPress={turnOff} disabled={busy} />
      </>
    ) : (
      <Button title="Create link" onPress={make} loading={busy} />
    );

  return (
    <Screen sheet header={<View style={{ height: 20 }} />} footer={footer}>
      <View style={styles.hero}>
        <Mascot size={88} mood={link ? 'excited' : 'happy'} fill={0.8} tile />
        <Text style={[Type.largeTitle, { textAlign: 'center' }]}>Connect Claude</Text>
        <Text style={[Type.callout, { textAlign: 'center' }]}>
          Ask Claude what's running low, tell it what you bought, or that the milk is finished. It updates {household.name}'s pantry for everyone.
        </Text>
      </View>

      {fresh ? (
        <Animated.View entering={Motion.rise} style={[styles.card, styles.linkCard]}>
          <Text style={Type.headline}>Your link</Text>
          <Text selectable style={styles.link}>
            {fresh}
          </Text>
          <Button title={copied ? 'Copied' : 'Copy link'} variant="secondary" onPress={copy} />
          <Text style={[Type.footnote, { color: Colors.low }]}>
            Shown only now. Anyone with this link can see and change your pantry, so keep it private.
          </Text>
        </Animated.View>
      ) : link ? (
        <View style={styles.card}>
          <View style={[styles.row, styles.divider]}>
            <Text style={[Type.body, { color: Colors.inkSecondary }]}>Link made</Text>
            <Text style={[Type.body, styles.value]}>{shortDate(link.created_at)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={[Type.body, { color: Colors.inkSecondary }]}>Last used by Claude</Text>
            <Text style={[Type.body, styles.value]}>{link.last_used_at ? shortDate(link.last_used_at) : 'Not yet'}</Text>
          </View>
        </View>
      ) : null}

      <View style={[styles.card, styles.note]}>
        <Text style={Type.headline}>Add it to Claude</Text>
        <Text style={Type.footnote}>1. In Claude, open Settings → Connectors → Add custom connector.</Text>
        <Text style={Type.footnote}>2. Name it Stocky and paste the link as the URL. Leave the other fields empty.</Text>
        <Text style={Type.footnote}>3. In a chat, try "What's running low at home?"</Text>
        {link && !fresh ? <Text style={Type.footnote}>Lost the link? Make a new one: the old one stops working.</Text> : null}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((Colors) => ({
  hero: { alignItems: 'center', gap: 10, paddingTop: 4 },
  card: { backgroundColor: Colors.card, borderRadius: Radius.card, paddingHorizontal: 16 },
  linkCard: { paddingVertical: 16, gap: 12 },
  link: {
    fontFamily: 'monospace',
    fontSize: 13,
    lineHeight: 19,
    color: Colors.ink,
    backgroundColor: Colors.field,
    borderRadius: Radius.field,
    padding: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 50, paddingVertical: 12 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.hairline },
  value: { flexShrink: 1, textAlign: 'right', fontWeight: '600' },
  note: { paddingVertical: 16, gap: 6 },
}));
