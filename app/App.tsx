import { Baloo2_700Bold } from '@expo-google-fonts/baloo-2/700Bold';
import { Mukta_400Regular } from '@expo-google-fonts/mukta/400Regular';
import { Mukta_600SemiBold } from '@expo-google-fonts/mukta/600SemiBold';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { BackHandler, KeyboardAvoidingView } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Chat } from './src/screens/Chat';
import { MemoryList } from './src/screens/MemoryList';
import { SettingsPage } from './src/screens/SettingsPage';
import { color } from './src/ui';
import { useApp } from './src/useApp';

export default function App() {
  const [fontsLoaded, fontError] = useFonts({ Baloo2_700Bold, Mukta_400Regular, Mukta_600SemiBold });
  const app = useApp();
  const [page, setPage] = useState<'chat' | 'memory' | 'settings'>('chat');
  const back = () => setPage('chat');

  useEffect(() => {
    if (page === 'chat') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => sub.remove();
  }, [page]);

  if (!app.ready || !(fontsLoaded || fontError)) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SafeAreaView style={{ flex: 1, backgroundColor: color.white }}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
          {page === 'chat' && <Chat app={app} onMemory={() => setPage('memory')} onSettings={() => setPage('settings')} />}
          {page === 'memory' && <MemoryList app={app} onBack={back} />}
          {page === 'settings' && <SettingsPage app={app} onBack={back} />}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
