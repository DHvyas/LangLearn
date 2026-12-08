// Web preview: the key is kept for this tab only.
let saved = null;
export async function saveKey(key) { saved = key; }
export async function loadKey() { return saved; }
export async function forgetKey() { saved = null; }
export async function canUseFaceID() { return false; }
export async function confirmItsYou() { return true; }
