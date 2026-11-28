const fs = require('node:fs/promises');
const path = require('node:path');
const { app, nativeImage } = require('electron');
const { root, inventory } = require('./release-inventory.cjs');
app.whenReady().then(async () => {
    const [keyFile, ...extra] = process.argv.slice(2).filter(arg => !arg.startsWith('--ozone-platform=') && arg !== '--disable-gpu');
    if (!keyFile || extra.length) throw new Error('Usage: npm run build -- /absolute/path/outside/repository/private.pem');
    const relative = path.relative(root, path.resolve(keyFile));
    if (!relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)) throw new Error('Signing key must be outside the repository');
    const privateKey = await fs.readFile(keyFile, 'utf8');
    const p = require('../src/main/addons/package');
    const previous = JSON.parse(await fs.readFile(path.join(root, 'addons/catalog/official.json'), 'utf8'));
    if (p.signingIdentity(p.sign({}, privateKey), true) !== p.signingIdentity(previous, true)) throw new Error('Use the current catalog signing key; this operation must not rotate the publisher identity');
    const thumbnail = async (bytes, width) => {
        const image = nativeImage.createFromBuffer(bytes);
        if (image.isEmpty()) throw new Error('Invalid artwork');
        return image.resize({ width, quality: 'best' }).toPNG().toString('base64');
    };
    await require('./publish-official-addons.cjs').publishOfficialAddons({ root, privateKey, thumbnail });
    await require('./publish-marketplace.cjs').publishMarketplace({ root, privateKey, thumbnail });
    await require('./publish-previews.cjs').publishPreviews({ root, keyFile });
    await inventory();
    await require('./verify-store.cjs').verify();
}).then(() => app.exit(0)).catch(error => { console.error(error.message); app.exit(1); });
