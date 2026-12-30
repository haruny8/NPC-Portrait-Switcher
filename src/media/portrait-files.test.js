import assert from 'node:assert/strict';
import test from 'node:test';
import { createPortraitFileStore, migratePortraitFiles } from './portrait-files.js';

const portrait = 'data:image/webp;base64,AAEC';
const expression = 'data:image/jpeg;base64,AwQF';

test('moves exact bytes for default portraits and expressions and skips them on retry', async () => {
    const files = new Map();
    const storePortrait = createPortraitFileStore(() => ({ getRequestHeaders: () => ({}) }), async (url, options) => {
        if (options.method === 'POST') {
            assert.equal(url, '/api/images/upload');
            const { filename, format, ch_name, image } = JSON.parse(options.body);
            assert.ok(filename.endsWith(`.${format}`));
            const path = `/user/images/${ch_name}/${filename}`;
            files.set(path, Buffer.from(image, 'base64'));
            return Response.json({ path });
        }
        return new Response(files.get(url), { status: files.has(url) ? 200 : 404 });
    });
    const entries = { 'avatar:test.png': [{ keyword: 'NPC', imageData: portrait, expressions: [{ keyword: 'Smile', imageData: expression }] }] };
    const [entry] = entries['avatar:test.png'];
    assert.deepEqual(await migratePortraitFiles(entries, storePortrait), { migrated: 2, retained: 0 });
    assert.match(entry.imageData, /\.webp$/);
    assert.match(entry.expressions[0].imageData, /\.jpg$/);
    assert.deepEqual(files.get(entry.imageData), Buffer.from([0, 1, 2]));
    assert.deepEqual(files.get(entry.expressions[0].imageData), Buffer.from([3, 4, 5]));
    assert.deepEqual(await migratePortraitFiles(entries, () => assert.fail('already migrated')), { migrated: 0, retained: 0 });
});

test('keeps inline data if the upload fails or the saved bytes differ', async () => {
    const storePortrait = createPortraitFileStore(() => ({ getRequestHeaders: () => ({}) }), async (url, options) => {
        if (options.method !== 'POST') return new Response(Buffer.from([0, 1, 9]));
        const { filename, format, ch_name } = JSON.parse(options.body);
        return format === 'jpg' ? new Response(null, { status: 500 }) : Response.json({ path: `/user/images/${ch_name}/${filename}` });
    });
    const entries = { 'avatar:test.png': [{ imageData: portrait, expressions: [{ imageData: expression }] }] };
    const before = structuredClone(entries);
    assert.deepEqual(await migratePortraitFiles(entries, storePortrait), { migrated: 0, retained: 2 });
    assert.deepEqual(entries, before);
});