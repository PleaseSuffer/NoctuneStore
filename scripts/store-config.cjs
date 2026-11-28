const repository = 'PleaseSuffer/NoctuneStore';
const rawRoot = 'https://raw.githubusercontent.com/' + repository + '/main/';
function versionId(entry) {
    if (!['theme', 'extension'].includes(entry.kind) || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(entry.id) || !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(entry.version)) throw new Error('Invalid package identity');
    return entry.kind + '-' + entry.id + '-' + entry.version;
}
function packageName(entry) { versionId(entry); return entry.id + '-' + entry.version + (entry.kind === 'theme' ? '.noctheme' : '.noctaddon'); }
const packagePath = entry => 'addons/distribution/' + entry.id + '/' + entry.version + '/' + packageName(entry);
function previewPath(entry) { versionId({ ...entry, kind: 'theme' }); return 'addons/previews/' + entry.id + '/' + entry.version + '/preview.webm'; }
const packageUrl = entry => rawRoot + packagePath(entry);
const previewUrl = entry => rawRoot + previewPath(entry);
module.exports = { repository, rawRoot, versionId, packageName, packagePath, previewPath, packageUrl, previewUrl };
