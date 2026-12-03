const storageKey = 'pyblocks.language';

function normalizeLanguage(language) {
  return ['en', 'zh-CN'].find(key => key.toLowerCase() === String(language).toLowerCase());
}

export function getSavedLanguage() {
  try {
    return normalizeLanguage(localStorage.getItem(storageKey)) ?? 'en';
  } catch {
    return 'en';
  }
}

export function saveLanguage(language) {
  try {
    localStorage.setItem(storageKey, language);
  } catch {
    // Language switching also works when browser storage is unavailable.
  }
}
