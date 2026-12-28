import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultSettings, MODULE_NAME } from '../config.js';
import { createSettingsStore } from './store.js';

test('keeps each character entry set after a character is deleted', () => {
    const stored = structuredClone(defaultSettings);
    stored.entriesByCharacter = {
        0: [{ keyword: 'NPC A' }],
        1: [{ keyword: 'NPC B' }],
        2: [{ keyword: 'NPC C' }],
    };
    stored.entriesMigrated = true;

    const context = {
        characterId: 0,
        characters: [
            { avatar: 'a.png' },
            { avatar: 'b.png' },
            { avatar: 'c.png' },
        ],
        extensionSettings: { [MODULE_NAME]: stored },
        saveSettingsDebounced() {},
    };
    const settings = createSettingsStore(() => context);

    assert.deepEqual(settings.getSettings().entries, [{ keyword: 'NPC A' }]);

    context.characters.splice(1, 1);
    context.characterId = 1;
    assert.deepEqual(settings.getSettings().entries, [{ keyword: 'NPC C' }]);

    context.characters.reverse();
    context.characterId = 0;
    assert.deepEqual(settings.getSettings().entries, [{ keyword: 'NPC C' }]);
});