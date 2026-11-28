const repository = 'PleaseSuffer/NoctuneStore';
function releaseTag(entry) {
    if (!['theme', 'extension'].includes(entry.kind) || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(entry.id) || !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(entry.version)) throw new Error('Invalid release identity');
    return `${entry.kind}-${entry.id}-${entry.version}`;
}
const releaseUrl = entry => `https://github.com/${repository}/releases/download/${releaseTag(entry)}`;
const packageName = entry => `${entry.id}-${entry.version}.${entry.kind === 'theme' ? 'noctheme' : 'noctaddon'}`;
const packageUrl = entry => `${releaseUrl(entry)}/${packageName(entry)}`;
const previewUrl = entry => `${releaseUrl({ ...entry, kind: 'theme' })}/preview.webm`;
module.exports = { repository, releaseTag, releaseUrl, packageName, packageUrl, previewUrl };
