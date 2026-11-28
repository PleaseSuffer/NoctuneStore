const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const config = require('./store-config.cjs');
const root = path.resolve(__dirname, '..');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
async function inventory() {
    let previous = { format: 'noctune-store-assets', formatVersion: 2, versions: [] };
    try { previous = JSON.parse(await fs.readFile(path.join(root, 'inventory.json'), 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    const releases = new Map(previous.versions.map(item => [config.versionId(item), item]));
    const directory = path.join(root, 'addons/distribution');
    for (const id of await fs.readdir(directory)) {
        if (!(await fs.lstat(path.join(directory, id))).isDirectory()) continue;
        for (const version of await fs.readdir(path.join(directory, id))) {
            if (!(await fs.lstat(path.join(directory, id, version))).isDirectory()) continue;
            for (const file of await fs.readdir(path.join(directory, id, version))) {
                if (!/\.(noctaddon|noctheme)$/.test(file)) continue;
                const kind = file.endsWith('.noctheme') ? 'theme' : 'extension';
                const entry = { id, version, kind }, tag = config.versionId(entry);
                const release = releases.get(tag) || { ...entry, assets: [] };
                if (file !== config.packageName(entry)) throw new Error('Unexpected package filename: ' + file);
                async function add(relative, name) {
                    const bytes = await fs.readFile(path.join(root, relative));
                    const asset = { name, path: relative, url: config.rawRoot + relative, sha256: hash(bytes), size: bytes.length };
                    const old = release.assets.find(item => item.name === name);
                    if (old && (old.sha256 !== asset.sha256 || old.size !== asset.size)) throw new Error('Published asset changed: ' + asset.url);
                    if (!old) release.assets.push(asset);
                    else Object.assign(old, asset);
                }
                await add(`addons/distribution/${id}/${version}/${file}`, file);
                const preview = `addons/previews/${id}/${version}`;
                try {
                    await fs.access(path.join(root, preview, 'preview.webm'));
                    if (kind !== 'theme') throw new Error('Unexpected extension preview');
                    await add(preview + '/preview.webm', 'preview.webm');
                    await add(preview + '/metadata.json', 'metadata.json');
                } catch (error) { if (error.code !== 'ENOENT') throw error; }
                release.assets.sort((a, b) => a.name.localeCompare(b.name));
                releases.set(tag, release);
            }
        }
    }
    const next = { format: previous.format, formatVersion: 2, versions: [...releases.values()].sort((a, b) => config.versionId(a).localeCompare(config.versionId(b))) };
    await fs.writeFile(path.join(root, 'inventory.json'), JSON.stringify(next, null, 2) + '\n');
    console.log(`Inventory: ${next.versions.length} versions, ${next.versions.reduce((n, r) => n + r.assets.length, 0)} assets`);
    return next;
}
module.exports = { inventory, hash, root };
if (require.main === module) inventory().catch(error => { console.error(error.message); process.exitCode = 1; });
