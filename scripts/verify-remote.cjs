const assert = require('node:assert/strict');
const { verify } = require('./verify-store.cjs');
const { hash } = require('./inventory.cjs');
async function verifyRemote() {
    const inventory = await verify();
    for (const version of inventory.versions) for (const asset of version.assets) {
        const response = await fetch(asset.url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
        assert(response.ok, 'Download failed: ' + response.status + ' ' + asset.url);
        const chunks = []; let size = 0;
        for await (const chunk of response.body) {
            size += chunk.length;
            if (size > asset.size) throw new Error('Remote asset exceeds expected size: ' + asset.url);
            chunks.push(chunk);
        }
        assert.equal(size, asset.size, 'Remote size: ' + asset.url);
        assert.equal(hash(Buffer.concat(chunks)), asset.sha256, 'Remote SHA-256: ' + asset.url);
        console.log('Verified: ' + asset.path);
    }
}
module.exports = { verifyRemote };
if (require.main === module) verifyRemote().catch(error => { console.error(error.message); process.exitCode = 1; });
