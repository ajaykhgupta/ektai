import { memo, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { reportLink } from '../core/report.ts';
import type { Message } from '../core/types.ts';
import type { Strings } from '../strings.ts';
import { bodySize, Button, color, Icon, IconButton, s, T } from '../ui';
import type { AppState } from '../useApp';
import { useVoice } from '../useVoice';

/** Where reports go. The button is hidden until an address is set for the build. */
const REPORT_EMAIL = process.env.EXPO_PUBLIC_REPORT_EMAIL;
/** Long enough for a pasted letter, short enough for every provider and our server. */
const MAX_QUESTION = 20_000;

type Props = { app: AppState; onMemory: () => void; onSettings: () => void };

export function Chat({ app, onMemory, onSettings }: Props) {
  const { t, messages, busy, error, settings } = app;
  const size = bodySize(settings.size);
  const last = messages[messages.length - 1];
  const waiting = last?.role === 'user' && !busy;
  const newestFirst = useMemo(() => [...messages].reverse(), [messages]);

  // Rows are only redrawn when what they show changes, so a long chat stays quick.
  const latest = useRef(app);
  latest.current = app;
  const act = useRef({
    more: () => latest.current.send(latest.current.t.tellMore),
    speak: (m: Message) => latest.current.speak(m),
    report: (m: Message) => {
      const { messages: all, t: words } = latest.current;
      const question = all[all.findIndex((x) => x.id === m.id) - 1]?.text ?? '';
      Linking.openURL(reportLink(REPORT_EMAIL!, `Ektai: ${words.report}`, question, m.text))
        .catch(() => Alert.alert(words.reportFailed));
    },
  }).current;

  const status = (
    <View style={{ gap: 12 }}>
      {busy && <T size={size} tone={color.quiet} accessibilityLiveRegion="polite">{t.thinking}</T>}
      {waiting && (
        <View style={c.problem} accessibilityLiveRegion="polite">
          <T size={size - 1}>{error ? t.errors[error] : t.unanswered}</T>
          <View style={c.actions}>
            {(error === 'bad-key' || error === 'free-not-ready')
              && <Button filled label={t.openSettings} onPress={onSettings} />}
            <Button label={t.tryAgain} onPress={app.retry} />
          </View>
        </View>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={[s.header, { paddingRight: 8 }]}>
        <T title size={30} accessibilityRole="header" numberOfLines={1} style={{ flex: 1, lineHeight: 42 }}>Ektai</T>
        <Pressable accessibilityRole="button" onPress={onMemory} style={c.memory}>
          <T bold size={17}>{t.menuMemory}</T>
        </Pressable>
        <IconButton name="settings" label={t.settings} onPress={onSettings} />
      </View>
      {messages.length === 0 ? (
        <FlatList data={t.examples} keyExtractor={(e) => e} contentContainerStyle={c.empty} keyboardShouldPersistTaps="handled"
          ListHeaderComponent={(
            <View style={{ gap: 14 }}>
              <T title size={28} accessibilityRole="header">{t.hello}</T>
              <T size={size} tone={color.quiet}>{t.helloMore}</T>
            </View>
          )}
          renderItem={({ item }) => <Button label={item} onPress={() => app.send(item)} />} />
      ) : (
        <FlatList inverted data={newestFirst} keyExtractor={(m) => String(m.id)} ListHeaderComponent={status}
          contentContainerStyle={c.list} keyboardShouldPersistTaps="handled"
          renderItem={({ item: m }) => (
            <Row m={m} t={t} size={size} act={act} more={m.id === last.id ? (busy ? 'off' : 'on') : 'none'}
              speaking={app.speaking === m.id} />
          )} />
      )}
      <Composer app={app} />
    </View>
  );
}

type RowProps = {
  m: Message; t: Strings; size: number; more: 'on' | 'off' | 'none'; speaking: boolean;
  act: { more: () => void; speak: (m: Message) => void; report: (m: Message) => void };
};

const Row = memo(({ m, t, size, more, speaking, act }: RowProps) => {
  if (m.role === 'user') {
    return (
      <View style={c.mine}>
        <T size={size} tone={color.white} selectable accessibilityLabel={`${t.you}: ${m.text}`}>{m.text}</T>
      </View>
    );
  }
  return (
    <View style={c.reply}>
      <T size={size} selectable accessibilityLabel={`Ektai: ${m.text}`}>{m.text}</T>
      {m.learned?.map((text) => (
        <View key={text} style={c.learned}>
          <Icon name="check" size={16} />
          <T size={size - 3} style={{ flexShrink: 1, minWidth: 0 }}>{t.remembered}: {text}</T>
        </View>
      ))}
      <View style={c.actions}>
        {more !== 'none' && <Button label={t.tellMore} disabled={more === 'off'} onPress={act.more} />}
        <Button label={speaking ? t.stop : t.listen} icon="speak" onPress={() => act.speak(m)} />
        {REPORT_EMAIL && <IconButton name="flag" label={t.report} onPress={() => act.report(m)} />}
      </View>
    </View>
  );
});

/** Keeps the draft to itself, so typing does not redraw the chat above. */
function Composer({ app }: { app: AppState }) {
  const { t, busy, settings } = app;
  const [draft, setDraft] = useState('');
  const voice = useVoice(settings.lang, setDraft);
  const size = bodySize(settings.size);
  const canSend = draft.trim().length > 0 && !busy && !voice.listening;
  const canTalk = voice.listening || (!draft.trim() && !busy);

  const send = () => {
    if (!canSend) return;
    app.send(draft);
    setDraft('');
  };
  const talk = () => {
    if (voice.listening) return voice.stop();
    app.hush();
    voice.start();
  };

  return (
    <View>
      {voice.problem && (
        <T size={size - 2} tone={color.quiet} accessibilityLiveRegion="polite" style={c.voiceProblem}>
          {t.voiceProblems[voice.problem]}
        </T>
      )}
      <View style={c.footer}>
        <TextInput value={draft} onChangeText={(text) => { setDraft(text); voice.clearProblem(); }} maxLength={MAX_QUESTION}
          placeholder={voice.listening ? t.listening : t.typeHere} editable={!voice.listening} accessibilityLabel={t.typeHere}
          placeholderTextColor={color.quiet} multiline maxFontSizeMultiplier={1.4} style={[s.input, c.input, { fontSize: size }]} />
        {canTalk ? (
          <Pressable accessibilityRole="button" accessibilityLabel={voice.listening ? t.stopListening : t.speakQuestion}
            onPress={talk} style={[c.send, voice.listening && { backgroundColor: color.brand }]}>
            <Icon name={voice.listening ? 'stop' : 'mic'} size={30} tone={voice.listening ? color.white : color.ink} />
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={t.send} accessibilityState={{ disabled: !canSend }}
            disabled={!canSend} onPress={send} style={[c.send, !canSend && { backgroundColor: color.line }]}>
            <Icon name="send" size={30} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const c = StyleSheet.create({
  memory: { minHeight: 48, paddingHorizontal: 14, borderRadius: 24, backgroundColor: color.tint, justifyContent: 'center' },
  empty: { flexGrow: 1, padding: 20, gap: 14, justifyContent: 'center', alignItems: 'flex-start' },
  list: { padding: 20, gap: 20 },
  mine: {
    alignSelf: 'flex-end', maxWidth: '85%', paddingVertical: 10, paddingHorizontal: 16,
    borderRadius: 20, borderBottomRightRadius: 4, backgroundColor: color.brand,
  },
  reply: { gap: 12 },
  learned: {
    alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingVertical: 4, paddingHorizontal: 12, borderRadius: 16, backgroundColor: color.note,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  problem: { gap: 12, padding: 16, borderRadius: 16, backgroundColor: color.tint },
  footer: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingVertical: 12, paddingHorizontal: 16,
    borderTopWidth: 1, borderTopColor: color.line,
  },
  voiceProblem: { paddingHorizontal: 20, paddingVertical: 8 },
  input: { flex: 1, maxHeight: 160, borderRadius: 28, paddingHorizontal: 20, paddingTop: 13, paddingBottom: 13 },
  send: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: color.accent },
});
