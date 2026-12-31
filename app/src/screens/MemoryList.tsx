import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import type { Memory } from '../core/types.ts';
import { bodySize, Button, color, Header, IconButton, s, T } from '../ui';
import type { AppState } from '../useApp';

export function MemoryList({ app, onBack }: { app: AppState; onBack: () => void }) {
  const { t, memories, changeMemories, settings } = app;
  const [editing, setEditing] = useState<Memory | null>(null);
  const [before, setBefore] = useState<Memory[] | null>(null);
  const size = bodySize(settings.size);

  const save = () => {
    const text = editing?.text.trim();
    if (text) changeMemories(memories.map((m) => (m.id === editing!.id ? { ...m, text } : m)));
    setEditing(null);
    setBefore(null);
  };
  const remove = (m: Memory) => {
    setBefore(memories);
    changeMemories(memories.filter((x) => x !== m));
  };

  const row = (m: Memory) => (
    <View key={m.id} style={c.row}>
      {editing?.id === m.id ? (
        <>
          <TextInput autoFocus value={editing.text} onChangeText={(text) => setEditing({ ...m, text })}
            onSubmitEditing={save} accessibilityLabel={t.edit} style={[s.input, { flex: 1, minWidth: 0, fontSize: size }]} />
          <Button filled label={t.save} onPress={save} />
        </>
      ) : (
        <>
          <T size={size} style={{ flex: 1 }}>{m.text}</T>
          <IconButton name="edit" label={`${t.edit}: ${m.text}`} onPress={() => setEditing(m)} />
          <IconButton name="trash" label={`${t.delete}: ${m.text}`} onPress={() => remove(m)} />
        </>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Header title={t.memoryTitle} backLabel={t.back} onBack={onBack} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 24 }} keyboardShouldPersistTaps="handled">
        <T size={size - 2} tone={color.quiet}>{memories.length ? t.memoryIntro : t.memoryEmpty}</T>
        {(['style', 'about'] as const).map((kind) => {
          const items = memories.filter((m) => m.kind === kind);
          return items.length > 0 && (
            <View key={kind}>
              <T title size={20} accessibilityRole="header">{t[kind]}</T>
              {items.map(row)}
            </View>
          );
        })}
      </ScrollView>
      {before && (
        <View style={c.undo} accessibilityLiveRegion="polite">
          <T size={18} tone={color.white} style={{ flex: 1 }}>{t.deleted}</T>
          <Button label={t.undo} onPress={() => { changeMemories(before); setBefore(null); }} />
        </View>
      )}
    </View>
  );
}

const c = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 60, paddingVertical: 4,
    borderBottomWidth: 1, borderBottomColor: color.line,
  },
  undo: {
    flexDirection: 'row', alignItems: 'center', margin: 16, padding: 8, paddingLeft: 20,
    borderRadius: 16, backgroundColor: color.ink,
  },
});
