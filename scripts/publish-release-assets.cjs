const { promisify } = require('node:util');
const execFile = promisify(require('node:child_process').execFile);
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const config = require('./store-config.cjs');
const { root, hash } = require('./release-inventory.cjs');
const { verify } = require('./verify-store.cjs');
const gh = async args => (await execFile('gh', args, { cwd: root, timeout: 180000, maxBuffer: 4 * 1024 * 1024 })).stdout;
async function lookup(tag) {
    try { return JSON.parse(await gh(['api', `repos/${config.repository}/releases/tags/${tag}`])); }
    catch (error) {
        if (!/HTTP 404/.test(error.stderr || '')) throw error;
        // A draft can exist before GitHub creates its tag. The tag endpoint then
        // returns 404; the authenticated release list still includes the draft.
        const pages = JSON.parse(await gh(['api', `repos/${config.repository}/releases?per_page=100`, '--paginate', '--slurp']));
        return pages.flat().find(release => release.tag_name === tag) || null;
    }
}
function checkAsset(expected, actual) {
    assert.equal(actual.size, expected.size, 'Remote asset size: ' + expected.url);
    assert.equal(actual.digest, 'sha256:' + expected.sha256, 'Remote asset hash: ' + expected.url);
}
async function publish(verifyOnly = false) {
    const inventory = await verify();
    // Validate every local upload before creating remote releases.
    if (!verifyOnly) for (const release of inventory.releases) for (const asset of release.assets) {
        const bytes = await fs.readFile(path.join(root, asset.path));
        assert.equal(hash(bytes), asset.sha256);
    }
    const queue = [...inventory.releases];
    async function worker() {
        while (queue.length) {
            const release = queue.shift();
            let remote = await lookup(release.tag);
            if (!remote) {
                if (verifyOnly) throw new Error('Missing remote release: ' + release.tag);
                await gh(['release', 'create', release.tag, '--repo', config.repository, '--draft', '--title', `${release.id} ${release.version}`, '--notes', `Noctune ${release.kind}: ${release.id} ${release.version}.\nPackages and previews are distributed as release assets. SHA-256 checksums are recorded in releases.json and the signed store catalogs.`]);
                remote = await lookup(release.tag);
                assert(remote, 'Created release is unavailable');
            }
            for (const asset of release.assets) {
                const present = remote.assets.find(item => item.name === asset.name);
                if (present) { checkAsset(asset, present); continue; }
                if (verifyOnly) throw new Error('Missing remote asset: ' + asset.url);
                await gh(['release', 'upload', release.tag, path.join(root, asset.path), '--repo', config.repository]);
            }
            remote = await lookup(release.tag);
            for (const asset of release.assets) checkAsset(asset, remote.assets.find(item => item.name === asset.name));
            if (remote.draft) {
                if (verifyOnly) throw new Error('Release is still a draft: ' + release.tag);
                // Address the verified release by ID: drafts need not have a tag yet.
                await gh(['api', '--method', 'PATCH', `repos/${config.repository}/releases/${remote.id}`, '-F', 'draft=false', '-f', 'make_latest=false']);
            }
            console.log(`Verified${verifyOnly ? '' : ' and published'}: ${release.tag}`);
        }
    }
    const results = await Promise.allSettled([worker(), worker()]);
    for (const result of results) if (result.status === 'rejected') throw result.reason;
}
if (require.main === module) publish(process.argv.includes('--verify-only')).catch(error => { console.error(error.message); process.exitCode = 1; });
