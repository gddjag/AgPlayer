import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const api = 'https://api.github.com/repos/gddjag/AgPlayer';
const endpoint = 'https://50fb972f4425789ab744ba4c6614221e.r2.cloudflarestorage.com';
const bucket = 'agplayer-releases';
const publicBase = 'https://download.agplayer.com';
const githubBase = 'https://github.com/gddjag/AgPlayer';
const allowedHosts = new Set(['api.github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com']);

export function validateTag(tag) {
  if (!/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag ?? '')) {
    throw new Error('A stable release tag vX.Y.Z is required');
  }
  return tag;
}

export function compareVersions(left, right) {
  const parse = value => {
    if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value ?? '')) throw new Error('A stable version X.Y.Z is required');
    return value.split('.').map(BigInt);
  };
  const a = parse(left);
  const b = parse(right);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  return 0;
}

export function buildLatest(manifest) {
  const tag = validateTag(manifest?.tag);
  const version = tag.slice(1);
  if (typeof manifest.publishedAt !== 'string' || !Number.isFinite(Date.parse(manifest.publishedAt))) throw new Error('A valid publishedAt timestamp is required');
  if (manifest.releaseNotesUrl !== `${githubBase}/releases/tag/${tag}`) throw new Error('Unexpected release notes URL');
  if (!Array.isArray(manifest.files) || !manifest.files.length) throw new Error('At least one release file is required');
  return {
    schemaVersion: 1,
    version,
    tag,
    publishedAt: manifest.publishedAt,
    releaseNotesUrl: manifest.releaseNotesUrl,
    files: manifest.files.map(file => {
      if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*\.(?:exe|dmg|apk)$/i.test(file.name) || !Number.isSafeInteger(file.size) || file.size <= 0 || !/^[a-f0-9]{64}$/.test(file.sha256)) {
        throw new Error('Invalid latest release file');
      }
      const name = encodeURIComponent(file.name);
      if (file.revision !== undefined && (![ `AgPlayer-${version}-macOS-universal.dmg`,
          `AgPlayer-Setup-${version}-x64.exe`, `AgPlayer-Setup-${version}-arm64.exe` ].includes(file.name)
          || typeof file.revision !== 'string' || !/^\d{8}$/.test(file.revision))) {
        throw new Error('Invalid desktop revision');
      }
      const revisionQuery = file.revision === undefined ? '' : `?revision=${file.revision}`;
      return {
        name: file.name,
        size: file.size,
        sha256: file.sha256,
        ...(file.revision === undefined ? {} : { revision: file.revision }),
        githubUrl: `${githubBase}/releases/download/${tag}/${name}${revisionQuery}`,
        r2Url: `${publicBase}/releases/${tag}/${name}${revisionQuery}`
      };
    })
  };
}

export function selectAssets(release, assets, tag) {
  if (release.tag_name !== tag || release.draft || release.prerelease || !release.published_at) {
    throw new Error('Release must be published, non-draft, and non-prerelease');
  }
  // Optional desktop downloads have their own verified manifest. Keep the app
  // update feed restricted to the existing four canonical installers.
  const variants = new Set(desktopVariants(tag).filter(file => !file.canonical).map(file => file.mirror));
  const selected = assets.filter(asset => /\.(?:exe|dmg|apk)$/i.test(asset.name) && !variants.has(asset.name));
  if (!selected.length) throw new Error('No installer assets: upload the installers, then rerun with the release tag');
  const names = new Set();
  for (const asset of selected) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*\.(?:exe|dmg|apk)$/i.test(asset.name) || names.has(asset.name.toLowerCase())) {
      throw new Error('installer names must be unique portable filenames using letters, digits, dots, underscores, or hyphens');
    }
    if (!Number.isSafeInteger(asset.id) || asset.id <= 0 || asset.state !== 'uploaded' || !Number.isSafeInteger(asset.size) || asset.size <= 0) {
      throw new Error(`installer is not fully uploaded: ${asset.name}`);
    }
    names.add(asset.name.toLowerCase());
  }
  // Starting with the shared release, both tested platform packages must exist.
  if (compareVersions(tag.slice(1), '1.0.3') >= 0) {
    for (const expected of [`AgPlayer-Setup-${tag.slice(1)}-x64.exe`, `AgPlayer-${tag.slice(1)}-macOS-universal.dmg`]) {
      if (!names.has(expected.toLowerCase())) throw new Error(`Synchronized Windows/macOS release requires ${expected}`);
    }
  }
  if (compareVersions(tag.slice(1), '1.0.9') >= 0) {
    const expected = `AgPlayer-${tag.slice(1)}-arm64-release.apk`;
    if (!names.has(expected.toLowerCase())) throw new Error(`Synchronized Android release requires ${expected}`);
  }
  if (compareVersions(tag.slice(1), '1.1.2') >= 0) {
    const expected = `AgPlayer-Setup-${tag.slice(1)}-arm64.exe`;
    if (!names.has(expected.toLowerCase())) throw new Error(`Synchronized Windows ARM64 release requires ${expected}`);
  }
  return selected.sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

// Follow only official asset redirects. Never forward the GitHub token to a CDN.
export async function githubRequest(url, binary = false, fetcher = fetch) {
  for (let redirects = 0; redirects < 5; redirects++) {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.port || parsed.username || parsed.password || !allowedHosts.has(parsed.hostname)) {
      throw new Error('Unexpected GitHub download host');
    }
    const headers = { Accept: binary ? 'application/octet-stream' : 'application/vnd.github+json', 'User-Agent': 'AgPlayer-release-sync' };
    if (parsed.hostname === 'api.github.com') {
      headers['X-GitHub-Api-Version'] = '2022-11-28';
      if (process.env.GH_TOKEN) headers.Authorization = `Bearer ${process.env.GH_TOKEN}`;
    }
    const response = await fetcher(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(120_000) });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location) throw new Error('GitHub redirect has no destination');
      url = new URL(location, url).href;
      continue;
    }
    if (!response.ok) throw new Error(`GitHub request failed (${response.status})`);
    return response;
  }
  throw new Error('Too many GitHub asset redirects');
}

export function desktopVariants(tag) {
  const version = tag.slice(1);
  // The universal DMG now serves both automatic updates and manual downloads.
  if (compareVersions(version, '1.2.4') > 0) {
    return [
      { id: 'windows-models', architectures: ['x64', 'arm64'], name: `AgPlayer-Setup-${version}-x64-arm64.exe` },
      { id: 'macos-arm64', architectures: ['arm64'], name: `AgPlayer-${version}-macOS-arm64.dmg` },
      { id: 'macos-x86_64', architectures: ['x86_64'], name: `AgPlayer-${version}-macOS-x86_64.dmg` },
      { id: 'macos-models', architectures: ['arm64', 'x86_64'], name: `AgPlayer-${version}-macOS-universal.dmg`, canonical: true }
    ].map(entry => ({ ...entry, bundledModels: true, mirror: entry.name }));
  }
  const models = '（内置伴奏分离模型版本）';
  return [
    { id: 'windows-models', architectures: ['x64', 'arm64'], bundledModels: true,
      mirror: `AgPlayer-Setup-${version}-x64-arm64-bundled-models.exe`, name: `AgPlayer-Setup-${version}-x64-arm64${models}.exe` },
    { id: 'macos-arm64', architectures: ['arm64'], bundledModels: false,
      mirror: `AgPlayer-${version}-macOS-arm64.dmg`, name: `AgPlayer-${version}-macOS-arm64.dmg` },
    { id: 'macos-x86_64', architectures: ['x86_64'], bundledModels: false,
      mirror: `AgPlayer-${version}-macOS-x86_64.dmg`, name: `AgPlayer-${version}-macOS-x86_64.dmg` },
    { id: 'macos-models', architectures: ['arm64', 'x86_64'], bundledModels: true,
      mirror: `AgPlayer-${version}-macOS-universal-bundled-models.dmg`, name: `AgPlayer-${version}-macOS-universal${models}.dmg` }
  ];
}

async function snapshot(tag) {
  const release = await (await githubRequest(`${api}/releases/tags/${tag}`)).json();
  if (!Number.isSafeInteger(release.id)) throw new Error('Invalid release ID');
  const assets = [];
  for (let page = 1; ; page++) {
    const batch = await (await githubRequest(`${api}/releases/${release.id}/assets?per_page=100&page=${page}`)).json();
    if (!Array.isArray(batch)) throw new Error('Invalid release asset list');
    assets.push(...batch);
    if (batch.length < 100) break;
  }
  const assetMeta = ({ id, name, size, digest, updated_at }) => ({ id, name, size, digest, updated_at });
  const variants = [];
  let sourceCommit;
  if (compareVersions(tag.slice(1), '1.1.8') >= 0) {
    sourceCommit = release.body?.match(/构建来源：`([a-f0-9]{40})`/)?.[1];
    if (!sourceCommit) throw new Error('Desktop variants require a source commit in the release notes');
    for (const {mirror, canonical} of desktopVariants(tag)) {
      const asset = assets.find(item => item.name === mirror);
      if (!asset || asset.state !== 'uploaded' || !Number.isSafeInteger(asset.id) || asset.id <= 0
          || !Number.isSafeInteger(asset.size) || asset.size <= 0 || !/^sha256:[a-f0-9]{64}$/.test(asset.digest)) {
        throw new Error(`Missing verified desktop variant: ${mirror}`);
      }
      if (!canonical) variants.push(assetMeta(asset));
    }
  }
  return {
    publishedAt: release.published_at, sourceCommit, variants,
    releaseNotesUrl: release.html_url,
    assets: selectAssets(release, assets, tag).map(({ id, name, size, digest, updated_at }) => ({ id, name, size, digest, updated_at }))
  };
}

async function sha256(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

export async function download(tag, directory) {
  const release = await snapshot(tag);
  await mkdir(directory, { recursive: true });
  const files = [];
  for (const asset of [...release.assets, ...release.variants]) {
    const path = join(directory, asset.name);
    const response = await githubRequest(`${api}/releases/assets/${asset.id}`, true);
    await pipeline(Readable.fromWeb(response.body), createWriteStream(path));
    if ((await stat(path)).size !== asset.size) throw new Error(`Incomplete download: ${asset.name}`);
    const hash = await sha256(path);
    if (asset.digest && asset.digest !== `sha256:${hash}`) throw new Error(`GitHub digest mismatch: ${asset.name}`);
    files.push({ name: asset.name, size: asset.size, sha256: hash });
  }
  if (JSON.stringify(release) !== JSON.stringify(await snapshot(tag))) throw new Error('Release assets changed during download; rerun after all uploads finish');
  const names = new Set(release.variants.map(asset => asset.name));
  await writeFile(join(directory, 'manifest.json'), JSON.stringify({ tag, publishedAt: release.publishedAt,
    releaseNotesUrl: release.releaseNotesUrl, files: files.filter(file => !names.has(file.name)),
    variants: files.filter(file => names.has(file.name)), sourceCommit: release.sourceCommit }));
  await writeFile(join(directory, 'SHA256SUMS'), files.filter(file => !names.has(file.name)).map(file => `${file.sha256}  ${file.name}\n`).join(''));
  console.log(`Verified ${files.length} installer asset(s) for ${tag}`);
}

export async function upload(tag, directory, run = execFileSync) {
  if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) throw new Error('R2 access key secrets are required');
  const manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'));
  if (manifest.tag !== tag || !Array.isArray(manifest.files) || !manifest.files.length) throw new Error('Invalid download manifest');
  const latest = buildLatest(manifest);
  // Validate everything before any remote write, including the final checksum file.
  selectAssets({ tag_name: tag, published_at: true }, manifest.files.map((file, i) => ({ ...file, id: i + 1, state: 'uploaded' })), tag);
  for (const file of manifest.files) {
    if ((await stat(join(directory, file.name))).size !== file.size || await sha256(join(directory, file.name)) !== file.sha256) throw new Error('Local installer changed after verification');
  }
  const sums = manifest.files.map(file => `${file.sha256}  ${file.name}\n`).join('');
  if (await readFile(join(directory, 'SHA256SUMS'), 'utf8') !== sums) throw new Error('Checksum file changed after verification');
  const aws = args => run('aws', [...args, '--endpoint-url', endpoint, '--region', 'auto'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  function existingR2Object(key) {
    try {
      return JSON.parse(aws(['s3api', 'head-object', '--bucket', bucket, '--key', key]));
    } catch (error) {
      const details = String(error.stderr ?? '') + ' ' + String(error.message ?? '');
      if (error.message === 'NoSuchKey' || String(error.stderr ?? '').trim() === 'NoSuchKey'
          || /[(](?:NoSuchKey|404)[)] when calling the HeadObject operation:/.test(details)) return null;
      throw error;
    }
  }
  const missing = [];
  // Preflight every immutable installer before creating any new release object.
  for (const file of manifest.files) {
    const key = `releases/${tag}/${file.name}`;
    const head = existingR2Object(key);
    if (!head) {
      missing.push(file);
      continue;
    }
    if (head.ContentLength !== file.size || head.Metadata?.sha256 !== file.sha256) {
      throw new Error(`Immutable R2 installer conflicts with existing object: ${file.name}`);
    }
  }
  for (const file of missing) {
    const key = `releases/${tag}/${file.name}`;
    aws(['s3', 'cp', join(directory, file.name), `s3://${bucket}/${key}`, '--only-show-errors', '--content-type', 'application/octet-stream', '--metadata', `sha256=${file.sha256}`]);
    const head = JSON.parse(aws(['s3api', 'head-object', '--bucket', bucket, '--key', key]));
    if (head.ContentLength !== file.size || head.Metadata?.sha256 !== file.sha256) throw new Error(`R2 object verification failed: ${file.name}`);
  }
  if (compareVersions(tag.slice(1), '1.1.8') >= 0) {
    for (const file of manifest.files) {
      const readback = join(directory, `verified-${file.name}`);
      aws(['s3api', 'get-object', '--bucket', bucket, '--key', `releases/${tag}/${file.name}`, readback]);
      if ((await stat(readback)).size !== file.size || await sha256(readback) !== file.sha256) {
        throw new Error(`Installer R2 readback mismatch: ${file.name}`);
      }
    }
  }
  let variantsPath;
  if (compareVersions(tag.slice(1), '1.1.8') >= 0) {
    const variants = desktopVariants(tag);
    if (!/^[a-f0-9]{40}$/.test(manifest.sourceCommit) || manifest.variants?.length !== variants.filter(file => !file.canonical).length) {
      throw new Error('Invalid variant metadata');
    }
    const files = [];
    for (const {mirror, canonical, ...entry} of variants) {
      const asset = (canonical ? manifest.files : manifest.variants).find(file => file.name === mirror);
      const path = join(directory, mirror);
      if (!asset || !Number.isSafeInteger(asset.size) || asset.size <= 0
          || (await stat(path)).size !== asset.size || await sha256(path) !== asset.sha256) {
        throw new Error(`Variant checksum mismatch: ${mirror}`);
      }
      files.push({ ...entry, sourceCommit: manifest.sourceCommit, size: asset.size, sha256: asset.sha256,
        githubUrl: `${githubBase}/releases/download/${tag}/${mirror}`,
        r2Url: `${publicBase}/releases/${tag}/${encodeURIComponent(entry.name)}` });
      // The canonical Universal installer already passed R2 readback above.
      if (canonical) continue;
      const key = `releases/${tag}/${entry.name}`;
      const head = await existingR2Object(key);
      if (head && (head.ContentLength !== asset.size || head.Metadata?.sha256 !== asset.sha256)) {
        throw new Error(`Immutable R2 variant conflict: ${entry.name}`);
      }
      if (!head) aws(['s3', 'cp', path, `s3://${bucket}/${key}`, '--only-show-errors',
        '--content-type', 'application/octet-stream', '--metadata', `sha256=${asset.sha256}`]);
      const readback = join(directory, `verified-${mirror}`);
      aws(['s3api', 'get-object', '--bucket', bucket, '--key', key, readback]);
      if ((await stat(readback)).size !== asset.size || await sha256(readback) !== asset.sha256) {
        throw new Error(`Variant R2 readback mismatch: ${entry.name}`);
      }
    }
    variantsPath = join(directory, 'desktop-variants.json');
    await writeFile(variantsPath, JSON.stringify({schemaVersion: 1, kind: 'desktop-download-variants',
      version: tag.slice(1), tag, files}, null, 2) + '\n');
  }
  // Publish checksums only after every installer has been uploaded and verified.
  aws(['s3', 'cp', join(directory, 'SHA256SUMS'), `s3://${bucket}/releases/${tag}/SHA256SUMS`, '--only-show-errors', '--content-type', 'text/plain; charset=utf-8', '--cache-control', 'no-cache']);
  const currentPath = join(directory, 'current-latest.json');
  let current;
  let currentExists = true;
  try {
    aws(['s3api', 'get-object', '--bucket', bucket, '--key', 'updates/latest.json', currentPath]);
  } catch (error) {
    const details = `${error.stderr ?? ''} ${error.message ?? ''}`;
    if (error.message !== 'NoSuchKey' && String(error.stderr ?? '').trim() !== 'NoSuchKey'
        && !/\((?:NoSuchKey|404)\) when calling the GetObject operation:/.test(details)) throw error;
    currentExists = false;
  }
  if (currentExists) {
    current = JSON.parse(await readFile(currentPath, 'utf8'));
    if (current.schemaVersion !== 1 || typeof current.version !== 'string') throw new Error('Invalid current latest metadata');
  }
  if (current && compareVersions(latest.version, current.version) < 0) {
    console.log(`Synced ${manifest.files.length} installer asset(s) for ${tag}; kept newer latest ${current.version}`);
    return;
  }
  if (current?.version === latest.version && current.files?.some(file => file.revision !== undefined)) {
    const verifiedCurrent = buildLatest(current);
    if (!isDeepStrictEqual(current, verifiedCurrent)) throw new Error('Invalid current revision metadata');
    for (const file of latest.files) {
      const previous = verifiedCurrent.files.find(old => old.name === file.name && old.size === file.size && old.sha256 === file.sha256);
      if (file.revision === undefined && previous?.revision !== undefined) {
        Object.assign(file, previous);
      }
    }
  }
  if (variantsPath) aws(['s3', 'cp', variantsPath, `s3://${bucket}/updates/desktop-variants.json`,
    '--only-show-errors', '--content-type', 'application/json; charset=utf-8', '--cache-control', 'no-cache']);
  const latestPath = join(directory, 'latest.json');
  await writeFile(latestPath, `${JSON.stringify(latest, null, 2)}\n`);
  if (latest.files.some(file => file.name.endsWith('.dmg'))) {
    aws(['s3', 'cp', latestPath, `s3://${bucket}/updates/macos/latest.json`, '--only-show-errors', '--content-type', 'application/json; charset=utf-8', '--cache-control', 'no-cache']);
  }
  aws(['s3', 'cp', latestPath, `s3://${bucket}/updates/latest.json`, '--only-show-errors', '--content-type', 'application/json; charset=utf-8', '--cache-control', 'no-cache']);
  console.log(`Synced ${manifest.files.length} installer asset(s) and latest metadata for ${tag}`);
}

export async function pruneOldReleases(tag, run = execFileSync) {
  validateTag(tag);
  if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) throw new Error('R2 access key secrets are required');
  const aws = args => run('aws', [...args, '--endpoint-url', endpoint, '--region', 'auto'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const latest = JSON.parse(aws(['s3', 'cp', `s3://${bucket}/updates/latest.json`, '-', '--only-show-errors']));
  const expectedFileCount = compareVersions(tag.slice(1), '1.1.2') >= 0 ? 4 : compareVersions(tag.slice(1), '1.0.9') >= 0 ? 3 : 2;
  if (latest.schemaVersion !== 1 || latest.tag !== tag || latest.version !== tag.slice(1)
      || !Array.isArray(latest.files) || latest.files.length !== expectedFileCount) {
    throw new Error('R2 latest tag is not the complete requested release');
  }
  const expected = buildLatest(latest);
  if (!isDeepStrictEqual(latest, expected)) throw new Error('R2 latest metadata verification failed');
  selectAssets({ tag_name: tag, published_at: true },
    latest.files.map((file, index) => ({ ...file, id: index + 1, state: 'uploaded' })), tag);
  for (const file of latest.files) {
    const key = `releases/${tag}/${file.name}`;
    const head = JSON.parse(aws(['s3api', 'head-object', '--bucket', bucket, '--key', key]));
    if (head.ContentLength !== file.size || head.Metadata?.sha256 !== file.sha256) {
      throw new Error(`Current R2 package verification failed: ${file.name}`);
    }
  }
  const obsolete = [];
  let continuation;
  do {
    const args = ['s3api', 'list-objects-v2', '--bucket', bucket, '--prefix', 'releases/v', '--no-paginate'];
    if (continuation) args.push('--continuation-token', continuation);
    const page = JSON.parse(aws(args));
    for (const { Key: key } of page.Contents ?? []) {
      const match = /^releases\/v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)\/(.+)$/.exec(key);
      if (!match) continue;
      const version = `${match[1]}.${match[2]}.${match[3]}`;
      if (compareVersions(version, latest.version) >= 0) continue;
      const name = match[4];
      if (name === `AgPlayer-Setup-${version}-x64.exe`
          || name === `AgPlayer-Setup-${version}-arm64.exe`
          || name === `AgPlayer-${version}-macOS-universal.dmg`
          || name === `AgPlayer-${version}-arm64-release.apk`
          || name === 'SHA256SUMS') obsolete.push(key);
    }
    continuation = page.IsTruncated ? page.NextContinuationToken : undefined;
    if (page.IsTruncated && !continuation) throw new Error('Incomplete R2 object listing; no packages deleted');
  } while (continuation);
  for (const key of obsolete) {
    aws(['s3api', 'delete-object', '--bucket', bucket, '--key', key]);
    let removed = false;
    try {
      aws(['s3api', 'head-object', '--bucket', bucket, '--key', key]);
    } catch (error) {
      if (!/NoSuchKey|Not Found|404/i.test(`${error.stderr ?? ''} ${error.message ?? ''}`)) throw error;
      removed = true;
    }
    if (!removed) throw new Error(`R2 object still exists after deletion: ${key}`);
    console.log(`Removed R2 object: ${key}`);
  }
  console.log(`Removed ${obsolete.length} superseded R2 release object(s); kept ${tag}`);
  return obsolete;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const tag = validateTag(process.env.RELEASE_TAG);
    const directory = join(process.env.RUNNER_TEMP || process.cwd(), 'agplayer-release-sync', tag);
    if (process.argv[2] === 'download') await download(tag, directory);
    else if (process.argv[2] === 'upload') await upload(tag, directory);
    else if (process.argv[2] === 'prune') await pruneOldReleases(tag);
    else throw new Error('Expected download, upload, or prune command');
  } catch (error) {
    // Avoid printing signed redirect URLs, subprocess environments, or credentials.
    console.error(error.code ? `Release sync failed (${error.code})` : error.message);
    process.exitCode = 1;
  }
}
