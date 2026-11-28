const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const config = require('./store-config.cjs');
const { root, hash } = require('./release-inventory.cjs');
const p = require('../src/main/addons/package');
const themes = require('../src/main/scene-themes');
async function verify({ requireLocal = false, requireStoreUrls = false } = {}) {
    const read = async file => JSON.parse(await fs.readFile(path.join(root, file), 'utf8'));
    const inventory = await read('releases.json');
    assert.equal(inventory.format, 'noctune-store-assets');
    assert.equal(inventory.formatVersion, 1);
    const assets = new Map(), tags = new Set();
    let localCount = 0;
    for (const release of inventory.releases) {
        assert.equal(release.tag, config.releaseTag(release));
        assert(!tags.has(release.tag), 'Duplicate release'); tags.add(release.tag);
        for (const asset of release.assets) {
            const isPackage = asset.name === config.packageName(release);
            assert(isPackage || release.kind === 'theme' && ['preview.webm', 'metadata.json'].includes(asset.name));
            const expectedPath = isPackage ? `addons/distribution/${release.id}/${release.version}/${asset.name}` : `addons/previews/${release.id}/${release.version}/${asset.name}`;
            assert.equal(asset.path, expectedPath);
            assert.equal(asset.url, `${config.releaseUrl(release)}/${asset.name}`);
            assert.match(asset.sha256, /^[a-f0-9]{64}$/);
            assert(Number.isSafeInteger(asset.size) && asset.size > 0);
            assert(!assets.has(asset.url), 'Duplicate asset'); assets.set(asset.url, asset);
            let bytes;
            try { bytes = await fs.readFile(path.join(root, asset.path)); }
            catch (error) { if (error.code === 'ENOENT' && !requireLocal) continue; throw error; }
            assert.equal(hash(bytes), asset.sha256, 'Local asset hash: ' + asset.path);
            assert.equal(bytes.length, asset.size);
            if (isPackage) {
                const pkg = (release.kind === 'theme' ? themes : p).validatePackage(JSON.parse(bytes));
                assert.equal(pkg.manifest.id, release.id);
                assert.equal(pkg.manifest.version, release.version);
                if (pkg.signature) p.signingIdentity(pkg, true);
            }
            localCount++;
        }
        assert(release.assets.some(asset => asset.name === config.packageName(release)), 'Release has no package');
    }
    const catalogs = [
        ['official', require('../src/main/addons/catalog').validateCatalog],
        ['marketplace', require('../src/main/addons/marketplace').validateCatalog],
        ['previews', require('../src/main/addons/previews').validateIndex],
    ];
    let legacyCount = 0;
    for (const [name, validate] of catalogs) {
        const catalog = await read(`addons/catalog/${name}.json`);
        validate(catalog);
        for (const entry of catalog.entries) {
            const url = name === 'previews' ? config.previewUrl(entry) : config.packageUrl({ ...entry, kind: entry.kind || 'extension' });
            if ((name === 'previews' ? entry.url : entry.packageUrl) !== url) {
                legacyCount++;
                assert(!requireStoreUrls, 'Catalog still uses legacy storage');
            }
            const asset = assets.get(url);
            assert(asset, 'Catalog asset missing from inventory: ' + url);
            assert.equal(asset.sha256, entry.sha256, 'Catalog hash differs from inventory');
            if (name === 'previews') assert.equal(asset.size, entry.size);
        }
    }
    console.log(`PASS: ${tags.size} releases, ${assets.size} assets, ${localCount} local files; three signed catalogs match the inventory. Legacy catalog URLs: ${legacyCount}.`);
    return inventory;
}
module.exports = { verify };
if (require.main === module) verify({ requireLocal: process.argv.includes('--require-local'), requireStoreUrls: process.argv.includes('--require-store-urls') }).catch(error => { console.error(error); process.exitCode = 1; });
