const INLINE_IMAGE = /^data:image\/(jpeg|png|webp|gif|avif|bmp);base64,/;
const PORTRAIT_FOLDER = 'NPC-Portrait-Switcher';

export function createPortraitFileStore(getContext, request = fetch) {
    return async function storePortrait(dataUrl) {
        const match = INLINE_IMAGE.exec(dataUrl);
        if (!match) return dataUrl;

        try {
            const bytes = atob(dataUrl.slice(match[0].length));
            if (!bytes.length) return dataUrl;

            const extension = match[1] === 'jpeg' ? 'jpg' : match[1];
            const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0')).join('');
            const name = `npc-portrait-${token}.${extension}`;
            const url = `/user/images/${PORTRAIT_FOLDER}/${name}`;
            const upload = await request('/api/images/upload', {
                method: 'POST',
                headers: getContext().getRequestHeaders(),
                body: JSON.stringify({ filename: name, format: extension, ch_name: PORTRAIT_FOLDER, image: dataUrl.slice(match[0].length) }),
                signal: AbortSignal.timeout(15000),
            });
            if (!upload.ok) return dataUrl;
            const { path } = await upload.json();
            if (path !== url && `/${path}` !== url) return dataUrl;

            const download = await request(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
            if (!download.ok) return dataUrl;
            const saved = new Uint8Array(await download.arrayBuffer());
            const identical = saved.length === bytes.length && saved.every((value, index) => value === bytes.charCodeAt(index));
            return identical ? url : dataUrl;
        } catch {
            return dataUrl;
        }
    };
}

export async function migratePortraitFiles(entriesByAvatar, storePortrait) {
    let migrated = 0;
    let retained = 0;
    for (const entries of Object.values(entriesByAvatar)) {
        if (!Array.isArray(entries)) continue;
        for (const entry of entries) {
            for (const portrait of [entry, ...(entry?.expressions ?? [])]) {
                const original = portrait?.imageData;
                if (typeof original !== 'string' || !original.startsWith('data:')) continue;
                const saved = await storePortrait(original);
                if (portrait.imageData !== original) continue;
                if (saved === original) {
                    retained++;
                } else {
                    portrait.imageData = saved;
                    migrated++;
                }
            }
        }
    }
    return { migrated, retained };
}