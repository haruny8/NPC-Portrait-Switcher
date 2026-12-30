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

    createSettingsStore(() => context).getSettings();
    assert.deepEqual(stored.entriesByCharacter, {
        0: [{ keyword: 'NPC A' }],
        1: [{ keyword: 'NPC B' }],
        2: [{ keyword: 'NPC C' }],
    });
});

test('prunes only exact unambiguous copies owned by a loaded character, once', () => {
    const duplicate = [{ keyword: 'Saved', imageData: 'data:image/png;base64,YQ==', expressions: [{ keyword: 'Smile', imageData: 'data:image/png;base64,Yg==' }] }];
    const unmatched = [{ keyword: 'Unmatched' }];
    const ambiguous = [{ keyword: 'Ambiguous' }];
    const unique = [{ ...duplicate[0], expressions: [] }];
    const stored = {
        entriesStorageVersion: 1,
        entriesByCharacter: { 4: structuredClone(duplicate), 5: unmatched, 6: ambiguous, 7: unique, 8: [] },
        entriesByAvatar: {
            'avatar:a.png': duplicate,
            'avatar:missing.png': unmatched,
            'avatar:b.png': ambiguous,
            'avatar:c.png': structuredClone(ambiguous),
        },
    };
    let saves = 0;
    const context = {
        characterId: 0,
        characters: [],
        extensionSettings: { [MODULE_NAME]: stored },
        saveSettingsDebounced() { saves++; },
    };
    createSettingsStore(() => context).getSettings();
    assert.equal(stored.entriesStorageVersion, 1);
    assert.equal(saves, 0);

    context.characters = [{ avatar: 'a.png' }, { avatar: 'b.png' }, { avatar: 'c.png' }];
    assert.deepEqual(createSettingsStore(() => context).getSettings().entries, duplicate);
    assert.deepEqual(stored.entriesByCharacter, { 5: unmatched, 6: ambiguous, 7: unique, 8: [] });
    assert.equal(stored.entriesStorageVersion, 2);

    createSettingsStore(() => context).getSettings();
    assert.equal(saves, 1);
    assert.deepEqual(stored.entriesByCharacter, { 5: unmatched, 6: ambiguous, 7: unique, 8: [] });
});