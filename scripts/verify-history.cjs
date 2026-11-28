const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
function compare(previous, current) {
    const versions = current.versions;
    for (const old of previous.versions || previous.releases) {
        const next = versions.find(v => v.kind === old.kind && v.id === old.id && v.version === old.version);
        assert(next, 'Published version removed: ' + old.id + ' ' + old.version);
        for (const asset of old.assets) {
            const found = next.assets.find(a => a.path === asset.path);
            assert(found, 'Published file removed: ' + asset.path);
            assert.equal(found.sha256, asset.sha256, 'Published SHA-256 changed: ' + asset.path);
            assert.equal(found.size, asset.size, 'Published size changed: ' + asset.path);
        }
    }
}
module.exports = { compare };
if (require.main === module) {
    try {
        const base = process.argv[2];
        if (!base || !/^[a-f0-9]{40}$/.test(base)) throw new Error('Usage: node scripts/verify-history.cjs <base-commit-sha>');
        const tree = execFileSync('git', ['ls-tree', '--name-only', base], { encoding: 'utf8' }).split(/\r?\n/);
        const file = tree.includes('inventory.json') ? 'inventory.json' : tree.includes('releases.json') ? 'releases.json' : null;
        if (!file) throw new Error('Base commit has no published inventory');
        compare(JSON.parse(execFileSync('git', ['show', base + ':' + file], { encoding: 'utf8' })), JSON.parse(fs.readFileSync('inventory.json')));
        console.log('PASS: published versions and hashes preserved.');
    } catch (error) { console.error(error.message); process.exitCode = 1; }
}
