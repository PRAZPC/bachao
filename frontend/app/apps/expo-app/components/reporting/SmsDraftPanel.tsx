import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { authColors, authFonts } from '../../app/config/authTheme';
import Svg, { Path } from 'react-native-svg';
import { ReportSheet } from './ReportSheet';

export function SmsDraftPanel({
  bottom, recipient, localSmoke, title, message, location, waiting, feedback, onBack, onOpen, onCopy, onDone,
}: {
  bottom: number; recipient?: string; localSmoke: boolean; title: string; message: string; location: string;
  waiting: boolean; feedback: string; onBack: () => void;
  onOpen: () => void; onCopy: () => void; onDone: () => void;
}) {
  const [, , , reference] = message.split('-');
  return (
    <ReportSheet bottom={bottom} onGripPress={onBack}>
      <ScrollView style={styles.scroll} bounces={false} showsVerticalScrollIndicator={false}>
        {waiting ? (
          <View style={styles.waitingHeader}>
            <Text accessibilityRole="header" style={styles.waitingTitle}>Waiting for you</Text>
            <Text style={styles.tag}>Unconfirmed</Text>
          </View>
        ) : (
          <View style={styles.gateway}>
            <View style={styles.gatewayArt} />
            <Text accessibilityRole="header" style={styles.gatewayName}>{localSmoke ? 'Local SMS draft' : 'Bachau Gateway'}</Text>
            <Text style={styles.caption}>{localSmoke ? 'No recipient' : recipient + ' · Not sent yet'}</Text>
          </View>
        )}
        <View style={styles.bubble}>
          <Text style={styles.bubbleTitle}>{'BACHAU · ' + title.toUpperCase()}</Text>
          <Text style={styles.bubbleDetail}>{location}</Text>
          {!waiting && (
            <>
              {!!reference && <Text style={styles.bubbleDetail}>{'Ref ' + reference}</Text>}
              <Text selectable style={styles.packet}>{message}</Text>
            </>
          )}
          <Svg pointerEvents="none" width={16} height={16} viewBox="0 0 16 16" style={styles.tail}>
            <Path d="M0 0L16 16Q5 16 0 11Z" fill="#34C759" />
          </Svg>
        </View>
        <Text style={styles.status}>{waiting ? 'Delivery is confirmed when the gateway matches your text.' : localSmoke ? 'Inspect the draft, then cancel it.' : 'Tap Send in Messages'}</Text>
        {!!feedback && <Text accessibilityRole="alert" style={styles.feedback}>{feedback}</Text>}
        <Pressable accessibilityRole="button" onPress={waiting ? onDone : onOpen} style={styles.action}>
          <Text style={styles.actionLabel}>{waiting ? 'I sent it' : 'Open Messages'}</Text>
        </Pressable>
        {!waiting && !!feedback && (
          <Pressable accessibilityRole="button" onPress={onCopy} style={styles.secondary}>
            <Text style={styles.secondaryLabel}>Copy message</Text>
          </Pressable>
        )}
      </ScrollView>
    </ReportSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  gateway: { minHeight: 91, paddingBottom: 8, paddingTop: 2, marginBottom: 6, alignItems: 'center',
    borderBottomWidth: 1, borderBottomColor: authColors.line, justifyContent: 'center', gap: 2 },
  gatewayArt: { width: 38, height: 38 },
  gatewayName: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 14 },
  caption: { fontFamily: authFonts.semibold, color: authColors.muted, fontSize: 11 },
  bubble: { alignSelf: 'flex-end', width: '88%', marginTop: 8, marginRight: 6, marginBottom: 5,
    borderRadius: 22, paddingVertical: 11, paddingHorizontal: 15, backgroundColor: '#34C759' },
  bubbleTitle: { fontFamily: authFonts.bold, color: '#fff', fontSize: 14, lineHeight: 21 },
  bubbleDetail: { fontFamily: authFonts.semibold, color: '#fff', fontSize: 12.5, lineHeight: 18 },
  packet: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', marginTop: 8, paddingTop: 8,
    fontFamily: authFonts.semibold, color: '#fff', fontSize: 10.5, letterSpacing: 0.4 },
  tail: { position: 'absolute', right: -5, bottom: 0 },
  waitingHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    minHeight: 42, gap: 8, paddingLeft: 46 },
  waitingTitle: { flex: 1, fontFamily: authFonts.heading, fontSize: 21, color: authColors.ink },
  tag: { borderRadius: 12, backgroundColor: '#FBE4D8', color: '#A8301A',
    paddingVertical: 4, paddingHorizontal: 8, fontFamily: authFonts.semibold, fontSize: 11 },
  status: { paddingRight: 10, marginBottom: 12, fontFamily: authFonts.body,
    color: authColors.muted, fontSize: 11.5, textAlign: 'right' },
  feedback: { fontFamily: authFonts.body, color: authColors.ink, marginBottom: 8 },
  action: { minHeight: 46, borderRadius: 23, backgroundColor: authColors.ink,
    justifyContent: 'center', alignItems: 'center' },
  actionLabel: { fontFamily: authFonts.bold, fontSize: 14, color: '#fff' },
  secondary: { minHeight: 42, justifyContent: 'center', alignItems: 'center' },
  secondaryLabel: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 14 },
});
