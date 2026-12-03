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
            if (entry) {
                assert.equal(pkg.manifest.id, entry.id);
                assert.equal(pkg.manifest.version, entry.version);
            } else {
                // Versioned packages may be committed before the owner signs the catalog.
                const inventory = require('../inventory.json');
                const release = inventory.versions.find(item => item.kind === kind && item.id === directory.name && item.version === pkg.manifest.version);
                assert(release, 'Unlisted source has no version inventory: ' + directory.name);
                const asset = release.assets.find(item => item.name === config.packageName(release));
                const bytes = Buffer.from(p.canonical(pkg));
                assert.equal(asset.sha256, require('node:crypto').createHash('sha256').update(bytes).digest('hex'));
                assert.equal(asset.size, bytes.length);
            }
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

test('theme cards preserve minimum player version and resolve default localized metadata', async () => {
    const fs = require('node:fs/promises'), path = require('node:path'), os = require('node:os');
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'noctune-theme-cards-'));
    try {
        const source = path.resolve(__dirname, '../themes/official/mercury-dream');
        await fs.cp(source, path.join(root, 'themes/official/mercury-dream'), { recursive: true });
        const legacy = path.join(root, 'themes/official/legacy-example');
        await fs.cp(source, legacy, { recursive: true });
        const manifest = JSON.parse(await fs.readFile(path.join(legacy, 'manifest.json'), 'utf8'));
        Object.assign(manifest, { id: 'legacy-example', name: 'Legacy example', description: 'Legacy theme without a minimum version' });
        delete manifest.minNoctuneVersion; delete manifest.localization;
        await fs.writeFile(path.join(legacy, 'manifest.json'), JSON.stringify(manifest));
        const { privateKey } = require('node:crypto').generateKeyPairSync('ed25519');
        await require('../scripts/publish-marketplace.cjs').publishMarketplace({
            root, privateKey: privateKey.export({ format: 'pem', type: 'pkcs8' }), trustedPublisher: () => 'Noctune',
            thumbnail: async () => 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==',
        });
        const catalog = JSON.parse(await fs.readFile(path.join(root, 'addons/catalog/marketplace.json'), 'utf8'));
        const mercury = catalog.entries.find(item => item.id === 'mercury-dream');
        assert.equal(mercury.minNoctuneVersion, '1.5.2');
        assert.equal(mercury.name, 'Mercury Dream');
        assert.match(mercury.description, /Soft background waves respond to bass/);
        assert.equal(catalog.entries.find(item => item.id === 'legacy-example').minNoctuneVersion, '1.4.1');
    } finally { await fs.rm(root, { recursive: true, force: true }); }
});
