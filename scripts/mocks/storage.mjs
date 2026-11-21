// scripts/mocks/storage.mjs
const storageMap = new Map();

export const Storage = {
  async getItem(key) {
    return storageMap.has(key) ? storageMap.get(key) : null;
  },
  async setItem(key, value) {
    storageMap.set(key, String(value));
  },
  async removeItem(key) {
    storageMap.delete(key);
  },
  clear() {
    storageMap.clear();
  },
  _getInternalMap() {
    return storageMap;
  },
};
