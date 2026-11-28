const assert = require('node:assert/strict');
const { verify } = require('./verify-store.cjs');
const { hash } = require('./inventory.cjs');
async function checkAsset(asset) {
    const response = await fetch(asset.url, { redirect: 'error', signal: AbortSignal.timeout(180000) });
    assert(response.ok, 'Download failed: ' + response.status + ' ' + asset.url);
    const chunks = []; let size = 0;
    for await (const chunk of response.body) {
        size += chunk.length;
        if (size > asset.size) throw new Error('Remote asset exceeds expected size: ' + asset.url);
        chunks.push(chunk);
    }
    assert.equal(size, asset.size, 'Remote size: ' + asset.url);
    assert.equal(hash(Buffer.concat(chunks)), asset.sha256, 'Remote SHA-256: ' + asset.url);
}
async function verifyRemote() {
    const inventory = await verify();
    const queue = inventory.versions.flatMap(version => version.assets);
    async function worker() {
        while (queue.length) {
            const asset = queue.shift();
            for (let attempt = 0; ; attempt++) {
                try { await checkAsset(asset); break; }
                catch (error) { if (attempt || error.code === 'ERR_ASSERTION') throw error; }
            }
            console.log('Verified: ' + asset.path);
        }
    }
    const results = await Promise.allSettled([worker(), worker(), worker()]);
    for (const result of results) if (result.status === 'rejected') throw result.reason;
}
module.exports = { verifyRemote };
if (require.main === module) verifyRemote().catch(error => { console.error(error.message); process.exitCode = 1; });
