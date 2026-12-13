// Device migration. The transfer payload is plaintext by design (profiles +
// settings) — the loud contrast with hashed match codes. Import REPLACES all
// profiles and settings on the target device after confirmation.

export function createTransferService({ storage }) {
  function exportData() {
    const profiles = storage.get('profiles', []);
    const settings = storage.get('settings', {});
    return {
      profiles: Array.isArray(profiles) ? profiles : [],
      settings: settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : {},
    };
  }

  function importData(payload) {
    const data = payload || {};
    const profiles = Array.isArray(data.profiles) ? data.profiles : [];
    const settings = data.settings && typeof data.settings === 'object' && !Array.isArray(data.settings)
      ? data.settings
      : {};
    storage.set('profiles', profiles);
    storage.set('settings', settings);
    return { profiles: profiles.length, settings };
  }

  return { exportData, importData };
}