(() => {
  'use strict';

  const manifestUrl = '/updates/latest.json';
  const variantsManifestUrl = '/updates/desktop-variants.json';
  const publishedDesktopVariants = {
  "schemaVersion": 1,
  "kind": "desktop-download-variants",
  "version": "1.2.6",
  "tag": "v1.2.6",
  "files": [
    {
      "id": "windows-models",
      "architectures": [
        "x64",
        "arm64"
      ],
      "name": "AgPlayer-Setup-1.2.6-x64-arm64.exe",
      "bundledModels": true,
      "sourceCommit": "a846ac856fd97aad67f5096177f93d0aea37ce0a",
      "size": 177380873,
      "sha256": "4f12a6d1ea09e96bb3f2ec3e444c3fb61c3a9c4641ed280ff017668ba9b34cbc",
      "githubUrl": "https://github.com/gddjag/AgPlayer/releases/download/v1.2.6/AgPlayer-Setup-1.2.6-x64-arm64.exe",
      "r2Url": "https://download.agplayer.com/releases/v1.2.6/AgPlayer-Setup-1.2.6-x64-arm64.exe"
    },
    {
      "id": "macos-arm64",
      "architectures": [
        "arm64"
      ],
      "name": "AgPlayer-1.2.6-macOS-arm64.dmg",
      "bundledModels": true,
      "sourceCommit": "a846ac856fd97aad67f5096177f93d0aea37ce0a",
      "size": 82838799,
      "sha256": "5bb3e8c2d0cef634dcd6c976d1517ae930ea8f8266d7dbc15202f7247c58bb4d",
      "githubUrl": "https://github.com/gddjag/AgPlayer/releases/download/v1.2.6/AgPlayer-1.2.6-macOS-arm64.dmg",
      "r2Url": "https://download.agplayer.com/releases/v1.2.6/AgPlayer-1.2.6-macOS-arm64.dmg"
    },
    {
      "id": "macos-x86_64",
      "architectures": [
        "x86_64"
      ],
      "name": "AgPlayer-1.2.6-macOS-x86_64.dmg",
      "bundledModels": true,
      "sourceCommit": "a846ac856fd97aad67f5096177f93d0aea37ce0a",
      "size": 91086504,
      "sha256": "5ebc3684da1ef42dceb69e9196cec83bc14580f2417c6fda9c1c96102afec8d4",
      "githubUrl": "https://github.com/gddjag/AgPlayer/releases/download/v1.2.6/AgPlayer-1.2.6-macOS-x86_64.dmg",
      "r2Url": "https://download.agplayer.com/releases/v1.2.6/AgPlayer-1.2.6-macOS-x86_64.dmg"
    },
    {
      "id": "macos-models",
      "architectures": [
        "arm64",
        "x86_64"
      ],
      "name": "AgPlayer-1.2.6-macOS-universal.dmg",
      "bundledModels": true,
      "sourceCommit": "a846ac856fd97aad67f5096177f93d0aea37ce0a",
      "size": 132432833,
      "sha256": "104c35cecddaa741402d6036bbb61eb70b2d14a2152eb95264c14c1724b303cf",
      "githubUrl": "https://github.com/gddjag/AgPlayer/releases/download/v1.2.6/AgPlayer-1.2.6-macOS-universal.dmg",
      "r2Url": "https://download.agplayer.com/releases/v1.2.6/AgPlayer-1.2.6-macOS-universal.dmg"
    }
  ]
};
  const maxManifestBytes = 65536;
  const requestTimeoutMs = 10000;
  const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
  const publishedWindowsRelease = Object.freeze({
  "version": "1.2.6",
  "size": 118246168,
  "githubUrl": "https://github.com/gddjag/AgPlayer/releases/download/v1.2.6/AgPlayer-Setup-1.2.6-x64.exe",
  "r2Url": "https://download.agplayer.com/releases/v1.2.6/AgPlayer-Setup-1.2.6-x64.exe",
  "sha256": "0D49A1CFF70131ABB314D3A870DD2809680CBC612CA2381D6E032BDDEFB9D6EE"
});
  const publishedWindowsArmRelease = Object.freeze({
  "version": "1.2.6",
  "size": 99418705,
  "githubUrl": "https://github.com/gddjag/AgPlayer/releases/download/v1.2.6/AgPlayer-Setup-1.2.6-arm64.exe",
  "r2Url": "https://download.agplayer.com/releases/v1.2.6/AgPlayer-Setup-1.2.6-arm64.exe",
  "sha256": "E0C143F613E103780328D30D81330292831EE50B21B971472633C8AF1B6854FE"
});
  const publishedMacRelease = Object.freeze({
  "version": "1.2.6",
  "size": 132432833,
  "githubUrl": "https://github.com/gddjag/AgPlayer/releases/download/v1.2.6/AgPlayer-1.2.6-macOS-universal.dmg",
  "r2Url": "https://download.agplayer.com/releases/v1.2.6/AgPlayer-1.2.6-macOS-universal.dmg",
  "sha256": "104C35CECDDAA741402D6036BBB61EB70B2D14A2152EB95264C14C1724B303CF"
});
  const publishedAndroidRelease = Object.freeze({
  "version": "1.2.6",
  "size": 74511570,
  "githubUrl": "https://github.com/gddjag/AgPlayer/releases/download/v1.2.6/AgPlayer-1.2.6-arm64-release.apk",
  "r2Url": "https://download.agplayer.com/releases/v1.2.6/AgPlayer-1.2.6-arm64-release.apk",
  "sha256": "559FF97667911606C918016CDA8EC8B60D82EFD88B6C0CEBE04C5916E657D2A7"
});

  function selectRelease(manifest, platform = 'windows', architecture = 'x64') {
    if (!manifest || manifest.schemaVersion !== 1 || typeof manifest.version !== 'string' || !stableVersion.test(manifest.version)) return null;
    const tag = `v${manifest.version}`;
    if (manifest.tag !== tag
      || typeof manifest.publishedAt !== 'string'
      || !Number.isFinite(Date.parse(manifest.publishedAt))
      || manifest.releaseNotesUrl !== `https://github.com/gddjag/AgPlayer/releases/tag/${tag}`
      || !Array.isArray(manifest.files)) return null;
    const names = {
      windows: `AgPlayer-Setup-${manifest.version}-${architecture}.exe`,
      macos: `AgPlayer-${manifest.version}-macOS-universal.dmg`,
      android: `AgPlayer-${manifest.version}-arm64-release.apk`
    };
    const name = names[platform];
    if (!name) return null;
    const matches = manifest.files.filter(item => item?.name === name);
    const file = matches[0];
    const expectedArchitecture = platform === 'windows' ? architecture : platform === 'macos' ? 'universal' : 'arm64';
    if (!file || matches.length !== 1 || (file.architecture !== undefined && file.architecture !== expectedArchitecture) || !Number.isSafeInteger(file.size) || file.size <= 0 || !/^[a-f0-9]{64}$/.test(file.sha256)) return null;
    const encodedName = encodeURIComponent(name);
    if (file.revision !== undefined && (!['macos', 'windows'].includes(platform) || typeof file.revision !== 'string' || !/^\d{8}$/.test(file.revision))) return null;
    const revisionQuery = file.revision === undefined ? '' : `?revision=${file.revision}`;
    const githubUrl = `https://github.com/gddjag/AgPlayer/releases/download/${tag}/${encodedName}${revisionQuery}`;
    const r2Url = `https://download.agplayer.com/releases/${tag}/${encodedName}${revisionQuery}`;
    if (file.githubUrl !== githubUrl || file.r2Url !== r2Url) return null;
    return { version: manifest.version, size: file.size, githubUrl, r2Url, sha256: file.sha256.toUpperCase() };
  }

  function enable(button, url) {
    button.dataset.downloadUrl = url;
    if (button.dataset.downloadBound !== 'true') {
      button.addEventListener('click', () => location.assign(button.dataset.downloadUrl));
      button.dataset.downloadBound = 'true';
    }
    button.disabled = false;
    button.classList.remove('disabled');
    button.removeAttribute('aria-disabled');
  }

  function selectDesktopVariants(manifest) {
    if (!manifest || manifest.schemaVersion !== 1 || manifest.kind !== 'desktop-download-variants'
      || manifest.version !== publishedWindowsRelease.version || manifest.tag !== `v${manifest.version}`
      || !Array.isArray(manifest.files) || manifest.files.length !== 4) return null;
    const version = manifest.version;
    const [major, minor, patch] = version.split('.').map(BigInt);
    const unified = major > 1n || (major === 1n && (minor > 2n || (minor === 2n && patch > 4n)));
    const specs = unified ? {
      'windows-models': [`AgPlayer-Setup-${version}-x64-arm64.exe`, ['x64', 'arm64'], true],
      'macos-arm64': [`AgPlayer-${version}-macOS-arm64.dmg`, ['arm64'], true],
      'macos-x86_64': [`AgPlayer-${version}-macOS-x86_64.dmg`, ['x86_64'], true],
      'macos-models': [`AgPlayer-${version}-macOS-universal.dmg`, ['arm64', 'x86_64'], true]
    } : {
      'windows-models': [`AgPlayer-Setup-${version}-x64-arm64（内置伴奏分离模型版本）.exe`, ['x64', 'arm64'], true, `AgPlayer-Setup-${version}-x64-arm64-bundled-models.exe`],
      'macos-arm64': [`AgPlayer-${version}-macOS-arm64.dmg`, ['arm64'], false],
      'macos-x86_64': [`AgPlayer-${version}-macOS-x86_64.dmg`, ['x86_64'], false],
      'macos-models': [`AgPlayer-${version}-macOS-universal（内置伴奏分离模型版本）.dmg`, ['arm64', 'x86_64'], true, `AgPlayer-${version}-macOS-universal-bundled-models.dmg`]
    };
    const releases = {};
    for (const file of manifest.files) {
      const spec = specs[file?.id];
      if (!spec || releases[file.id] || file.name !== spec[0] || file.bundledModels !== spec[2]
        || !Array.isArray(file.architectures) || JSON.stringify(file.architectures) !== JSON.stringify(spec[1])
        || !Number.isSafeInteger(file.size) || file.size <= 0 || !/^[a-f0-9]{64}$/.test(file.sha256)
        || !/^[a-f0-9]{40}$/.test(file.sourceCommit)) return null;
      if (unified && file.id === 'macos-models' &&
          (file.sha256.toUpperCase() !== publishedMacRelease.sha256.toUpperCase() || file.size !== publishedMacRelease.size)) return null;
      const encoded = encodeURIComponent(file.name);
      const githubEncoded = encodeURIComponent(spec[3] || file.name);
      if (file.revision !== undefined && (typeof file.revision !== 'string'
        || !/^\d{8}$/.test(file.revision))) return null;
      const revisionQuery = file.revision === undefined ? '' : `?revision=${file.revision}`;
      if (file.githubUrl !== `https://github.com/gddjag/AgPlayer/releases/download/${manifest.tag}/${githubEncoded}${revisionQuery}`
        || file.r2Url !== `https://download.agplayer.com/releases/${manifest.tag}/${encoded}${revisionQuery}`) return null;
      releases[file.id] = { ...file, version, sha256: file.sha256.toUpperCase() };
    }
    return releases;
  }

  function releaseFilename(release) {
    return decodeURIComponent(release.r2Url.split('?')[0].split('/').at(-1));
  }

  function showArchitectureLabel(select) {
    const label = select?.nextElementSibling;
    const option = select?.selectedOptions?.[0];
    if (!label?.classList.contains('architecture-current') || !option) return;
    label.textContent = option.textContent;
    label.dataset.i18n = option.dataset.i18n;
    label.hidden = false;
  }

  function ensureDownloadDetails() {
    const windows = document.querySelector('#windows');
    const macos = document.querySelector('#macos');
    const android = document.querySelector('#android');
    if (!windows || !macos || !android) return;
    const details = (systemKey, systemText, filename, size) => {
      const list = document.createElement('dl');
      list.className = 'platform-meta';
      list.innerHTML = `<div><dt data-i18n="downloadPage.meta.system">${AG.t('downloadPage.meta.system')}</dt><dd data-i18n="${systemKey}">${systemText}</dd></div><div><dt data-i18n="downloadPage.meta.filename">${AG.t('downloadPage.meta.filename')}</dt><dd data-meta="filename">${filename}</dd></div><div><dt data-i18n="downloadPage.meta.size">${AG.t('downloadPage.meta.size')}</dt><dd data-meta="size">${size}</dd></div>`;
      return list;
    };
    if (!windows.querySelector('.platform-meta')) windows.querySelector('h2, h3')?.after(details('downloadPage.windows.system', AG.t('downloadPage.windows.system'), 'AgPlayer-Setup-1.1.4-x64.exe', '37.3 MB'));
    if (!macos.querySelector('.platform-meta')) macos.querySelector('h2, h3')?.after(details('downloadPage.macos.system', AG.t('downloadPage.macos.system'), 'AgPlayer-1.1.4-macOS-universal.dmg', '110.8 MB'));
    if (!android.querySelector('.platform-meta')) android.querySelector('h2, h3')?.after(details('downloadPage.android.system', AG.t('downloadPage.android.system'), 'AgPlayer-1.1.4-arm64-release.apk', '227.0 MB'));
    const platforms = windows.closest('.platforms');
    let checksum = document.querySelector('#windows-checksum');
    if (!checksum) {
      checksum = document.createElement('div');
      checksum.id = 'windows-checksum';
      checksum.className = 'release-checksum';
      checksum.hidden = true;
      checksum.innerHTML = `<div class="checksum-row"><span data-i18n="downloadPage.checksum.windowsLabel">${AG.t('downloadPage.checksum.windowsLabel')}</span><code id="windows-sha256"></code><button type="button" id="windows-sha256-copy" disabled aria-disabled="true" data-i18n="downloadPage.checksum.copy">${AG.t('downloadPage.checksum.copy')}</button></div>`;
    }
    if (platforms && checksum.previousElementSibling !== platforms) platforms.insertAdjacentElement('afterend', checksum);
  }

  async function readManifest(response) {
    const declaredLength = response.headers.get('content-length');
    if (declaredLength !== null && (!/^\d+$/.test(declaredLength) || Number(declaredLength) > maxManifestBytes)) return null;
    if (!response.body?.getReader) return null;
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!(value instanceof Uint8Array)) return null;
        size += value.byteLength;
        if (size > maxManifestBytes) {
          await reader.cancel();
          return null;
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }

  function renderLinkedRelease(platform, release) {
    const primary = document.querySelector(`#${platform} .download-${platform}-primary`);
    const github = document.querySelector(`#${platform} .download-${platform}-github`);
    if (!primary || !github) return;
    primary.href = release.r2Url;
    github.href = release.githubUrl;
    github.title = decodeURIComponent(release.githubUrl.split("?")[0].split("/").at(-1));
    const filename = document.querySelector(`#${platform} [data-meta="filename"]`);
    const size = document.querySelector(`#${platform} [data-meta="size"]`);
    const checksum = document.querySelector(`#${platform}-sha256`);
    if (filename) filename.textContent = releaseFilename(release);
    if (size) size.textContent = `${(release.size / 1048576).toFixed(1)} MB`;
    if (checksum) checksum.textContent = release.sha256;
  }

  function bindChecksumCopy(platform) {
    const button = document.querySelector(`#${platform}-sha256-copy`);
    const value = document.querySelector(`#${platform}-sha256`);
    if (button && value) button.addEventListener('click', () => {
      void navigator.clipboard?.writeText(value.textContent).catch(() => {});
    });
  }

  async function hydrateDownloads() {
    ensureDownloadDetails();
    bindChecksumCopy('macos');
    bindChecksumCopy('android');
    const primary = document.querySelector('.download-primary');
    const github = document.querySelector('.download-github');
    const status = document.querySelector('#windows-download-status');
    const checksum = document.querySelector('#windows-checksum');
    const checksumValue = document.querySelector('#windows-sha256');
    const checksumCopy = document.querySelector('#windows-sha256-copy');
    if (!primary || !github || !status || !checksum || !checksumValue || !checksumCopy) return;
    const architecture = document.querySelector('#windows-architecture');
    const armOption = document.querySelector('#windows-architecture option[value="arm64"]');
    const bundledOption = document.querySelector('#windows-architecture option[value="bundled"]');
    const macArchitecture = document.querySelector('#macos-architecture');
    const macOptions = ['arm64', 'x86_64', 'bundled'].map(value => document.querySelector(`#macos-architecture option[value="${value}"]`));
    const windowsReleases = { x64: publishedWindowsRelease, arm64: publishedWindowsArmRelease };
    const macReleases = { universal: publishedMacRelease };
    const renderSelectedMacRelease = () => {
      showArchitectureLabel(macArchitecture);
      renderLinkedRelease('macos', macReleases[macArchitecture?.value] || macReleases.universal);
    };
    macArchitecture?.addEventListener('change', renderSelectedMacRelease);
    const renderVariantOptions = () => {
      if (bundledOption) bundledOption.disabled = !windowsReleases.bundled;
      ['arm64', 'x86_64', 'bundled'].forEach((key, i) => { if (macOptions[i]) macOptions[i].disabled = !macReleases[key]; });
    };
    renderVariantOptions();
    if (architecture) architecture.value = 'x64';
    const renderArchitectureOption = () => {
      if (!armOption) return;
      armOption.disabled = !windowsReleases.arm64;
      armOption.dataset.i18n = windowsReleases.arm64 ? 'downloadPage.windows.arm64' : 'downloadPage.windows.arm64Pending';
      armOption.textContent = AG.t(armOption.dataset.i18n);
    };
    renderArchitectureOption();
    let activeRelease = publishedWindowsRelease;
    const renderRelease = release => {
      showArchitectureLabel(architecture);
      activeRelease = release;
      enable(primary, release.r2Url);
      enable(github, release.githubUrl);
      github.title = decodeURIComponent(release.githubUrl.split("?")[0].split("/").at(-1));
      const filename = document.querySelector('#windows [data-meta="filename"]');
      const size = document.querySelector('#windows [data-meta="size"]');
      if (filename) filename.textContent = releaseFilename(release);
      if (size && Number.isSafeInteger(release.size)) size.textContent = `${(release.size / 1048576).toFixed(1)} MB`;
      checksumValue.textContent = release.sha256;
      checksum.removeAttribute('hidden');
      checksumCopy.disabled = false;
      checksumCopy.removeAttribute('aria-disabled');
      status.textContent = '';
      status.hidden = true;
    };
    checksumCopy.addEventListener('click', () => {
      void navigator.clipboard?.writeText(activeRelease.sha256).catch(() => {});
    });
    architecture?.addEventListener('change', () => {
      const release = windowsReleases[architecture.value];
      if (release) renderRelease(release);
    });
    renderRelease(publishedWindowsRelease);
    renderLinkedRelease('macos', publishedMacRelease);
    renderLinkedRelease('android', publishedAndroidRelease);
    const applyDesktopVariants = manifest => {
      const variants = selectDesktopVariants(manifest);
      if (!variants) return;
      windowsReleases.bundled = variants['windows-models'];
      Object.assign(macReleases, {arm64: variants['macos-arm64'], x86_64: variants['macos-x86_64'], bundled: variants['macos-models']});
      renderVariantOptions();
      if (macArchitecture && !macReleases[macArchitecture.value]) macArchitecture.value = 'arm64';
      renderRelease(windowsReleases[architecture?.value] || windowsReleases.x64);
      renderSelectedMacRelease();
    };
    const loadDesktopVariants = async () => {
      if (!bundledOption && !macArchitecture) return;
      applyDesktopVariants(publishedDesktopVariants);
      const abort = new AbortController();
      const deadline = setTimeout(() => abort.abort(), requestTimeoutMs);
      try {
        const response = await fetch(variantsManifestUrl, {cache:'no-store', credentials:'omit', headers:{Accept:'application/json'}, signal:abort.signal});
        if (!response.ok) return;
        const text = await readManifest(response);
        if (text !== null) applyDesktopVariants(JSON.parse(text));
      } catch (_) {
        // Keep the verified variant fallbacks if this independent endpoint is unavailable.
      } finally {
        clearTimeout(deadline);
      }
    };
    void loadDesktopVariants();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
    try {
      const response = await fetch(manifestUrl, {
        cache: 'no-store',
        credentials: 'omit',
        headers: { Accept: 'application/json' },
        signal: controller.signal
      });
      if (!response.ok) return;
      const text = await readManifest(response);
      if (text === null) return;
      const manifest = JSON.parse(text);
      const release = selectRelease(manifest);
      const macRelease = selectRelease(manifest, 'macos');
      const androidRelease = selectRelease(manifest, 'android');
      const armRelease = selectRelease(manifest, 'windows', 'arm64');
      const hasArmFile = manifest.files?.some(file => file?.name === `AgPlayer-Setup-${manifest.version}-arm64.exe`);
      if (!release || !macRelease || !androidRelease) return;
      const [major, minor, patch] = manifest.version.split('.').map(BigInt);
      const requiresArm = major > 1n || (major === 1n && (minor > 1n || (minor === 1n && patch > 2n)));
      // Legacy three-file manifests remain usable; any supplied ARM64 file must validate.
      if ((requiresArm || hasArmFile) && !armRelease) return;
      windowsReleases.x64 = release;
      windowsReleases.arm64 = armRelease;
      renderArchitectureOption();
      renderRelease(windowsReleases[architecture?.value] || release);
      macReleases.universal = macRelease;
      renderSelectedMacRelease();
      renderLinkedRelease('android', androidRelease);
    } catch (_) {
      // Keep the last published downloads when live metadata is unavailable.
    } finally {
      clearTimeout(timeout);
    }
  }

  if (document.body?.dataset.page === 'download' || document.querySelector('#download .download-primary')) void hydrateDownloads();
})();
