import * as SecureStore from 'expo-secure-store';

// The phone's encrypted store. One key at a time: the provider in use.
const NAME = 'provider-key';

export const loadKey = async () => (await SecureStore.getItemAsync(NAME)) ?? '';
export const saveKey = (key: string) => SecureStore.setItemAsync(NAME, key);
export const deleteKey = () => SecureStore.deleteItemAsync(NAME);
