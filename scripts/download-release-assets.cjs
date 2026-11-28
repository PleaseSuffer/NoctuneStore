const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { promisify } = require('node:util');
const execFile = promisify(require('node:child_process').execFile);
const { repository } = require('./store-config.cjs');
const { root, hash } = require('./release-inventory.cjs');
async function download() {
    const inventory = await require('./verify-store.cjs').verify();
    for (const release of inventory.releases) {
        const missing = [];
        for (const asset of release.assets) {
            try {
                const bytes = await fs.readFile(path.join(root, asset.path));
                assert.equal(hash(bytes), asset.sha256, 'Existing local asset changed: ' + asset.path);
            } catch (error) { if (error.code !== 'ENOENT') throw error; missing.push(asset); }
        }
        if (!missing.length) continue;
        const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'noctune-assets-'));
        try {
            await execFile('gh', ['release', 'download', release.tag, '--repo', repository, '--dir', temporary, ...missing.flatMap(asset => ['--pattern', asset.name])], { timeout: 180000 });
            // Verify every downloaded file before adding it to the local release archive.
            for (const asset of missing) {
                const bytes = await fs.readFile(path.join(temporary, asset.name));
                assert.equal(bytes.length, asset.size);
                assert.equal(hash(bytes), asset.sha256, 'Downloaded asset hash: ' + asset.url);
            }
            for (const asset of missing) {
                const target = path.join(root, asset.path);
                await fs.mkdir(path.dirname(target), { recursive: true });
                await fs.copyFile(path.join(temporary, asset.name), target, require('node:fs').constants.COPYFILE_EXCL);
            }
            console.log('Downloaded and verified: ' + release.tag);
        } finally { await fs.rm(temporary, { recursive: true, force: true }); }
    }
}
if (require.main === module) download().catch(error => { console.error(error.message); process.exitCode = 1; });
