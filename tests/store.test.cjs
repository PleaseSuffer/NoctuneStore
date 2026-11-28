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
test('signed catalogs reject a package URL outside the exact store release', () => {
    const { privateKey } = require('node:crypto').generateKeyPairSync('ed25519');
    const tampered = structuredClone(marketplace);
    delete tampered.signature;
    tampered.entries = tampered.entries.filter(entry => entry.channel === 'community');
    tampered.entries[0].packageUrl = 'https://github.com/attacker/store/releases/download/test/package.noctheme';
    const signed = p.sign(tampered, privateKey.export({ format: 'pem', type: 'pkcs8' }));
    assert.throws(() => validateCatalog(signed, () => 'Noctune'), /адрес пакета/);
});
test('release names reject traversal and keep theme and extension identities distinct', () => {
    assert.throws(() => config.releaseTag({ kind: 'theme', id: '../secret', version: '1.0.0' }));
    assert.throws(() => config.releaseTag({ kind: 'theme', id: 'example', version: '1.0.0/file' }));
    assert.notEqual(config.releaseTag({ kind: 'theme', id: 'example', version: '1.0.0' }), config.releaseTag({ kind: 'extension', id: 'example', version: '1.0.0' }));
});
test('all catalog package and preview hashes resolve to the release inventory', async () => {
    await require('../scripts/verify-store.cjs').verify();
});
test('all current extension and theme sources produce valid package identities', async () => {
    const fs = require('node:fs/promises');
    const path = require('node:path');
    const { root } = require('../scripts/release-inventory.cjs');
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
