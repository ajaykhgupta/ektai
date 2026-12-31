import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import type { AskError } from '../core/providers.ts';
import type { Lang, ProviderId, Settings } from '../core/types.ts';
import { bodySize, Button, Choice, color, Header, s, T } from '../ui';
import type { AppState } from '../useApp';

const PROVIDERS: [ProviderId, string][] = [
  ['claude', 'Claude'], ['openai', 'OpenAI'], ['deepseek', 'DeepSeek'], ['openrouter', 'OpenRouter'],
];
const LANGS: [Lang, string][] = [['en', 'English'], ['hi', 'हिंदी']];

export function SettingsPage({ app, onBack }: { app: AppState; onBack: () => void }) {
  const { t, settings, changeSettings } = app;
  const { source, keyFrom } = settings;
  const [ownKey, setOwnKey] = useState(source !== 'free');
  const [provider, setProvider] = useState<ProviderId>(keyFrom ?? 'claude');
  const [key, setKey] = useState('');
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<AskError | null>(null);
  const [sure, setSure] = useState(false);

  const connect = async () => {
    setChecking(true);
    setProblem(null);
    const failed = await app.connect(provider, key.trim());
    setProblem(failed);
    if (!failed) setKey('');
    setChecking(false);
  };

  return (
    <View style={{ flex: 1 }}>
      <Header title={t.settings} backLabel={t.back} onBack={onBack} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 28 }} keyboardShouldPersistTaps="handled">
        <View style={c.group}>
          <T title size={20} accessibilityRole="header">{t.whoAnswers}</T>
          <Choice on={!ownKey} onPress={() => { setOwnKey(false); changeSettings({ source: 'free' }); }}>
            <T bold>{t.free}</T>
            <T size={17}>{t.freeNote}</T>
          </Choice>
          <Choice on={ownKey} onPress={() => { setOwnKey(true); if (keyFrom) changeSettings({ source: keyFrom }); }}>
            <T bold>{t.ownKey}</T>
            <T size={17}>{t.ownKeyNote}</T>
          </Choice>
          {ownKey && (
            <View style={c.group}>
              <T bold size={17}>{t.keyFrom}</T>
              <View style={c.wrap}>
                {PROVIDERS.map(([id, name]) => (
                  <Choice key={id} on={provider === id} onPress={() => { setProvider(id); setProblem(null); }} style={c.half}>
                    <T bold size={18}>{name}</T>
                  </Choice>
                ))}
              </View>
              {keyFrom === provider && <T bold size={18} tone={color.brand}>✓ {t.connected}</T>}
              <T bold size={17}>{t.apiKey}</T>
              <TextInput value={key} onChangeText={setKey} placeholder={t.paste} accessibilityLabel={t.apiKey}
                placeholderTextColor={color.quiet} secureTextEntry autoCapitalize="none" autoCorrect={false}
                autoComplete="off" style={s.input} />
              <T size={16} tone={color.quiet}>{t.keyNote}</T>
              {problem && <T size={17} tone={color.danger} accessibilityLiveRegion="polite">{t.errors[problem]}</T>}
              <Button filled label={checking ? t.connecting : t.connect} disabled={checking || !key.trim()} onPress={connect} />
            </View>
          )}
          <View style={c.soon}>
            <T bold tone={color.quiet}>{t.chatgpt}</T>
            <T size={17} tone={color.quiet}>{t.chatgptNote}</T>
          </View>
        </View>

        <View style={c.group}>
          <T title size={20} accessibilityRole="header">{t.language}</T>
          <View style={c.wrap}>
            {LANGS.map(([id, name]) => (
              <Choice key={id} on={settings.lang === id} onPress={() => changeSettings({ lang: id })} style={c.half}>
                <T bold style={{ textAlign: 'center' }}>{name}</T>
              </Choice>
            ))}
          </View>
        </View>

        <View style={c.group}>
          <T title size={20} accessibilityRole="header">{t.textSize}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {t.sizes.map((name, i) => (
              <Choice key={name} on={settings.size === i} onPress={() => changeSettings({ size: i as Settings['size'] })} style={c.third}>
                <T bold size={bodySize(i as Settings['size']) - 2} numberOfLines={1} adjustsFontSizeToFit
                  style={{ textAlign: 'center' }}>{name}</T>
              </Choice>
            ))}
          </View>
        </View>

        <View>
          <T title size={20} accessibilityRole="header">{t.more}</T>
          <View style={c.row}>
            <T style={{ flex: 1 }}>{t.readAloud}</T>
            <Switch value={settings.readAloud} onValueChange={(readAloud) => changeSettings({ readAloud })}
              accessibilityLabel={t.readAloud} trackColor={{ true: color.brand, false: color.edge }} thumbColor={color.white} />
          </View>
          <Pressable accessibilityRole="button" style={c.delete}
            onPress={() => { if (sure) app.deleteEverything().then(onBack); else setSure(true); }}>
            <T bold tone={color.danger}>{sure ? t.deleteSure : t.deleteAll}</T>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const c = StyleSheet.create({
  group: { gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  half: { flexGrow: 1, flexBasis: '45%' },
  third: { flex: 1, minHeight: 60, paddingHorizontal: 4, justifyContent: 'center' },
  soon: { padding: 14, borderWidth: 2, borderStyle: 'dashed', borderColor: color.soft, borderRadius: 16 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 60, borderBottomWidth: 1, borderBottomColor: color.line },
  delete: { minHeight: 60, justifyContent: 'center' },
});
