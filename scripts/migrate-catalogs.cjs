// Relocate existing catalogs without rebuilding or re-signing any package.
const fs = require('node:fs/promises');
const path = require('node:path');
const p = require('../src/main/addons/package');
const publisher = require('../src/shared/addon-publishers');
const config = require('./store-config.cjs');
const { root } = require('./inventory.cjs');
const { verify } = require('./verify-store.cjs');
async function migrate(keyFile) {
    const relative = path.relative(await fs.realpath(root), await fs.realpath(keyFile));
    if (!relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)) throw new Error('Signing key must be outside the repository');
    await verify({ requireStoreUrls: false });
    const privateKey = await fs.readFile(keyFile, 'utf8');
    const signer = p.signingIdentity(p.sign({}, privateKey), true);
    if (publisher(signer) !== 'Noctune') throw new Error('Key is not pinned as a Noctune publisher');
    const validators = {
        official: require('../src/main/addons/catalog').validateCatalog,
        marketplace: require('../src/main/addons/marketplace').validateCatalog,
        previews: require('../src/main/addons/previews').validateIndex,
    };
    const pending = [];
    for (const [name, validate] of Object.entries(validators)) {
        const file = path.join(root, 'addons/catalog', name + '.json');
        const catalog = JSON.parse(await fs.readFile(file, 'utf8'));
        validate(catalog);
        if (p.signingIdentity(catalog, true) !== signer) throw new Error('Use the current catalog key. Publisher rotation is not part of storage migration.');
        let changed = false;
        for (const entry of catalog.entries) {
            const field = name === 'previews' ? 'url' : 'packageUrl';
            const url = name === 'previews' ? config.previewUrl(entry) : config.packageUrl({ ...entry, kind: entry.kind || 'extension' });
            if (entry[field] !== url) { entry[field] = url; changed = true; }
        }
        if (!changed) continue;
        catalog.revision++;
        if (catalog.generatedAt) catalog.generatedAt = new Date().toISOString();
        const signed = p.sign(catalog, privateKey);
        validate(signed);
        pending.push({ file, signed });
    }
    // Finish validation of every catalog before writing any changes.
    for (const { file, signed } of pending) {
        const temporary = file + '.tmp';
        await fs.writeFile(temporary, p.canonical(signed) + '\n', { flag: 'wx' });
        await fs.rename(temporary, file);
        console.log('Migrated and signed: ' + path.relative(root, file));
    }
    await verify({ requireStoreUrls: true });
    if (!pending.length) console.log('Catalogs already use NoctuneStore; no revisions changed.');
}
module.exports = { migrate };
if (require.main === module) {
    const [flag, keyFile, ...extra] = process.argv.slice(2);
    if (flag !== '--key' || !keyFile || extra.length) {
        console.error('Usage: node scripts/migrate-catalogs.cjs --key /path/outside/repository/current-private.pem');
        process.exitCode = 1;
    } else migrate(keyFile).catch(error => { console.error(error.message); process.exitCode = 1; });
}
