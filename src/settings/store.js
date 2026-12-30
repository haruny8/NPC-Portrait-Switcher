import { defaultSettings, MODULE_NAME } from '../config.js';

function indexEntryLists(lists) {
    const index = new Map();
    for (const [key, entries] of Object.entries(lists)) {
        if (!Array.isArray(entries) || !entries.length) continue;
        const contents = JSON.stringify(entries);
        index.set(contents, index.has(contents) ? null : key);
    }
    return index;
}

export function createSettingsStore(getContext = () => SillyTavern.getContext()) {
    function migrateCharacterEntries(context, stored) {
        if (stored.entriesStorageVersion >= 1 || !context.characters?.length) return;

        const entriesByCharacter = stored.entriesByCharacter ?? {};
        const entriesByAvatar = stored.entriesByAvatar ?? {};
        const activeAvatar = context.characters[context.characterId]?.avatar;

        context.characters.forEach((character, characterId) => {
            const avatar = character?.avatar;
            if (typeof avatar !== 'string' || !avatar) return;

            const avatarKey = `avatar:${avatar}`;
            if (Array.isArray(entriesByAvatar[avatarKey])) return;

            const indexedEntries = entriesByCharacter[String(characterId)];
            const cardEntries = character.data?.extensions?.[MODULE_NAME]?.entries;
            const entries = Array.isArray(indexedEntries)
                ? indexedEntries
                : Array.isArray(cardEntries)
                    ? cardEntries
                    : avatar === activeAvatar && !stored.entriesMigrated
                        ? stored.entries
                        : [];
            entriesByAvatar[avatarKey] = structuredClone(Array.isArray(entries) ? entries : []);
        });

        stored.entriesByCharacter = entriesByCharacter;
        stored.entriesByAvatar = entriesByAvatar;
        stored.entries = [];
        stored.entriesMigrated = true;
        stored.entriesStorageVersion = 2;
        context.saveSettingsDebounced();
    }

    function pruneDuplicateEntries(context, stored) {
        if (stored.entriesStorageVersion !== 1 || !context.characters?.length) return;

        const activeKeys = new Set(context.characters.filter(character => character?.avatar).map(character => `avatar:${character.avatar}`));
        if (!activeKeys.size) return;
        const legacyLists = indexEntryLists(stored.entriesByCharacter ?? {});
        const avatarLists = indexEntryLists(stored.entriesByAvatar ?? {});
        for (const [contents, legacyKey] of legacyLists) {
            if (legacyKey !== null && activeKeys.has(avatarLists.get(contents))) {
                delete stored.entriesByCharacter[legacyKey];
            }
        }
        stored.entriesStorageVersion = 2;
        context.saveSettingsDebounced();
    }

    function getSettings() {
        const context = getContext();
        const { extensionSettings } = context;
        if (!extensionSettings[MODULE_NAME]) {
            extensionSettings[MODULE_NAME] = structuredClone(defaultSettings);
        }
        const stored = extensionSettings[MODULE_NAME];
        for (const key of Object.keys(defaultSettings)) {
            if (stored[key] === undefined) {
                stored[key] = structuredClone(defaultSettings[key]);
            }
        }
        migrateCharacterEntries(context, stored);
        pruneDuplicateEntries(context, stored);

        const characterId = context.characterId;
        if (characterId === undefined || characterId === null) return stored;

        const avatar = context.characters?.[characterId]?.avatar;
        if (typeof avatar !== 'string' || !avatar) return stored;
        const entryStoreKey = `avatar:${avatar}`;
        if (!Array.isArray(stored.entriesByAvatar[entryStoreKey])) {
            stored.entriesByAvatar[entryStoreKey] = [];
            context.saveSettingsDebounced();
        }

        return new Proxy(stored, {
            get(target, property) {
                return property === 'entries' ? target.entriesByAvatar[entryStoreKey] : target[property];
            },
            set(target, property, value) {
                if (property === 'entries') {
                    target.entriesByAvatar[entryStoreKey] = value;
                } else {
                    target[property] = value;
                }
                return true;
            },
        });
    }

    function saveSettings() {
        const context = getContext();
        getSettings();
        context.saveSettingsDebounced();
    }

    return { getSettings, saveSettings };
}