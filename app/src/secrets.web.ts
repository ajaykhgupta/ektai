// Browsers have no encrypted store, so the key is forgotten on reload.
let current = '';

export const loadKey = async () => current;
export const saveKey = async (key: string) => { current = key; };
export const deleteKey = async () => { current = ''; };
