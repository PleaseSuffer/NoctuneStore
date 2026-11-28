const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../scripts/store-config.cjs');
const p = require('../src/main/addons/package');
const { validateCatalog } = require('../src/main/addons/marketplace');
const marketplace = require('../addons/catalog/marketplace.json');
test('remote catalog is signed by the existing pinned publisher', () => {
    validateCatalog(marketplace);
    const tampered = structuredClone(marketplace);
    tampered.entries[0].name += ' changed';
    assert.throws(() => validateCatalog(tampered));
});
test('signed catalogs reject a package URL outside the exact store path', () => {
    const { privateKey } = require('node:crypto').generateKeyPairSync('ed25519');
    const tampered = structuredClone(marketplace);
    delete tampered.signature;
    tampered.entries = tampered.entries.filter(entry => entry.channel === 'community');
    tampered.entries[0].packageUrl = 'https://github.com/attacker/store/releases/download/test/package.noctheme';
    const signed = p.sign(tampered, privateKey.export({ format: 'pem', type: 'pkcs8' }));
    assert.throws(() => validateCatalog(signed, () => 'Noctune'), /адрес пакета/);
});
test('package identities reject traversal and keep theme and extension identities distinct', () => {
    assert.throws(() => config.versionId({ kind: 'theme', id: '../secret', version: '1.0.0' }));
    assert.throws(() => config.versionId({ kind: 'theme', id: 'example', version: '1.0.0/file' }));
    assert.notEqual(config.versionId({ kind: 'theme', id: 'example', version: '1.0.0' }), config.versionId({ kind: 'extension', id: 'example', version: '1.0.0' }));
});
test('all catalog package and preview hashes resolve to the repository inventory', async () => {
    await require('../scripts/verify-store.cjs').verify();
});
test('all current extension and theme sources produce valid package identities', async () => {
    const fs = require('node:fs/promises');
    const path = require('node:path');
    const { root } = require('../scripts/inventory.cjs');
    const themes = require('../src/main/scene-themes');
    const official = require('../addons/catalog/official.json');
    for (const [relative, kind] of [['addons/official', 'extension'], ['addons/community', 'extension'], ['themes/official', 'theme'], ['themes/community', 'theme']]) {
        for (const directory of await fs.readdir(path.join(root, relative), { withFileTypes: true })) {
            if (!directory.isDirectory()) continue;
            const pkg = await (kind === 'theme' ? themes : p).packDirectory(path.join(root, relative, directory.name));
            const entry = (relative === 'addons/official' ? official : marketplace).entries.find(item => item.id === directory.name);
            assert(entry, 'Source not found in catalog: ' + directory.name);
            assert.equal(pkg.manifest.id, entry.id);
            assert.equal(pkg.manifest.version, entry.version);
        }
    }
});

test('every current source reproduces the published payload byte for byte', async () => {
    const fs = require('node:fs/promises');
    const themes = require('../src/main/scene-themes');
    for (const [directory, kind] of [['addons/official','extension'],['addons/community','extension'],['themes/official','theme'],['themes/community','theme']]) {
        for (const source of await fs.readdir(directory, { withFileTypes: true })) {
            if (!source.isDirectory()) continue;
            const pkg = await (kind === 'theme' ? themes : p).packDirectory(directory + '/' + source.name);
            const published = JSON.parse(await fs.readFile(config.packagePath({ ...pkg.manifest, kind }), 'utf8'));
            const { signature, ...payload } = published;
            assert.equal(p.canonical(pkg), p.canonical(payload), source.name);
        }
    }
});

test('published history rejects deleted versions, missing assets and changed bytes', () => {
    const { compare } = require('../scripts/verify-history.cjs');
    const current = require('../inventory.json');
    compare(current, structuredClone(current));
    for (const mutate of [
        next => next.versions.pop(),
        next => next.versions[0].assets.pop(),
        next => next.versions[0].assets[0].sha256 = '0'.repeat(64),
        next => next.versions[0].assets[0].size++,
    ]) {
        const next = structuredClone(current); mutate(next);
        assert.throws(() => compare(current, next));
    }
});

test('store URLs bind kind, ID, version and filename to a raw repository path', () => {
    const entry = { kind: 'theme', id: 'example', version: '1.0.0' };
    assert.equal(config.packageUrl(entry), 'https://raw.githubusercontent.com/PleaseSuffer/NoctuneStore/main/addons/distribution/example/1.0.0/example-1.0.0.noctheme');
    assert.equal(config.previewUrl(entry), 'https://raw.githubusercontent.com/PleaseSuffer/NoctuneStore/main/addons/previews/example/1.0.0/preview.webm');
    const { privateKey } = require('node:crypto').generateKeyPairSync('ed25519');
    const key = privateKey.export({ format: 'pem', type: 'pkcs8' });
    for (const transform of [
        url => url.replace('/NoctuneStore/', '/OtherStore/'),
        url => url.replace('/main/', '/other/'),
        url => url + '?download=1',
        url => url + '#fragment',
        url => url.replace('/addons/', '/%61ddons/'),
        url => url.replace('https:', 'http:'),
    ]) {
        const catalog = structuredClone(marketplace);
        delete catalog.signature;
        catalog.entries = catalog.entries.filter(e => e.channel === 'community');
        catalog.entries[0].packageUrl = transform(catalog.entries[0].packageUrl);
        assert.throws(() => validateCatalog(p.sign(catalog, key), () => 'Noctune'));
    }
});
