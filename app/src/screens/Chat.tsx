import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import type { Message } from '../core/types.ts';
import { bodySize, Button, color, Icon, IconButton, s, T } from '../ui';
import type { AppState } from '../useApp';

type Props = { app: AppState; onMemory: () => void; onSettings: () => void };

export function Chat({ app, onMemory, onSettings }: Props) {
  const { t, messages, busy, error, settings } = app;
  const [draft, setDraft] = useState('');
  const size = bodySize(settings.size);
  const last = messages[messages.length - 1];
  const waiting = last?.role === 'user' && !busy;
  const canSend = draft.trim().length > 0 && !busy;

  const send = () => {
    if (!canSend) return;
    app.send(draft);
    setDraft('');
  };

  const bubble = ({ item: m }: { item: Message }) => {
    if (m.role === 'user') return <View style={c.mine}><T size={size} tone={color.white}>{m.text}</T></View>;
    return (
      <View style={c.reply}>
        <T size={size} selectable>{m.text}</T>
        {m.learned?.map((text) => (
          <View key={text} style={c.learned}>
            <Icon name="check" size={16} />
            <T size={size - 3} style={{ flexShrink: 1 }}>{t.remembered}: {text}</T>
          </View>
        ))}
        <View style={c.actions}>
          {m === last && <Button label={t.tellMore} disabled={busy} onPress={() => app.send(t.tellMore)} />}
          <Button label={app.speaking === m.id ? t.stop : t.listen} icon="speak" onPress={() => app.speak(m)} />
        </View>
      </View>
    );
  };

  const status = (
    <View style={{ gap: 12 }}>
      {busy && <T size={size} tone={color.quiet} accessibilityLiveRegion="polite">{t.thinking}</T>}
      {waiting && (
        <View style={c.problem} accessibilityLiveRegion="polite">
          <T size={size - 1}>{t.errors[error ?? 'other']}</T>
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
        <T title size={30} accessibilityRole="header" style={{ flex: 1, lineHeight: 42 }}>Ektai</T>
        <Pressable accessibilityRole="button" onPress={onMemory} style={c.memory}>
          <T bold size={17}>{t.menuMemory}</T>
        </Pressable>
        <IconButton name="settings" label={t.settings} onPress={onSettings} />
      </View>
      {messages.length === 0 ? (
        <View style={c.empty}>
          <T title size={28}>{t.hello}</T>
          <T size={size} tone={color.quiet}>{t.helloMore}</T>
          {t.examples.map((e) => <Button key={e} label={e} onPress={() => app.send(e)} />)}
        </View>
      ) : (
        <FlatList inverted data={[...messages].reverse()} keyExtractor={(m) => String(m.id)} renderItem={bubble}
          ListHeaderComponent={status} contentContainerStyle={c.list} keyboardShouldPersistTaps="handled" />
      )}
      <View style={c.footer}>
        <TextInput value={draft} onChangeText={setDraft} placeholder={t.typeHere} accessibilityLabel={t.typeHere}
          placeholderTextColor={color.quiet} multiline style={[s.input, c.input, { fontSize: size }]} />
        <Pressable accessibilityRole="button" accessibilityLabel={t.send} accessibilityState={{ disabled: !canSend }}
          disabled={!canSend} onPress={send} style={[c.send, !canSend && { backgroundColor: color.line }]}>
          <Icon name="send" size={30} />
        </Pressable>
      </View>
    </View>
  );
}

const c = StyleSheet.create({
  memory: { minHeight: 48, paddingHorizontal: 14, borderRadius: 24, backgroundColor: color.tint, justifyContent: 'center' },
  empty: { flex: 1, padding: 20, gap: 14, justifyContent: 'center', alignItems: 'flex-start' },
  list: { padding: 20, gap: 20 },
  mine: {
    alignSelf: 'flex-end', maxWidth: '85%', paddingVertical: 10, paddingHorizontal: 16,
    borderRadius: 20, borderBottomRightRadius: 4, backgroundColor: color.brand,
  },
  reply: { gap: 12, alignItems: 'flex-start' },
  learned: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingHorizontal: 12,
    borderRadius: 16, backgroundColor: color.note,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  problem: { gap: 12, padding: 16, borderRadius: 16, backgroundColor: color.tint },
  footer: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingVertical: 12, paddingHorizontal: 16,
    borderTopWidth: 1, borderTopColor: color.line,
  },
  input: { flex: 1, maxHeight: 160, borderRadius: 28, paddingHorizontal: 20, paddingTop: 13, paddingBottom: 13 },
  send: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: color.accent },
});
