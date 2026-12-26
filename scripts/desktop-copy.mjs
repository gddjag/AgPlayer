// Use the same phrases in the HTML fallback, homepage, and both languages.
export function desktopCopy(source, version) {
  return source
    .replace(/（(?:常规纯净版|内置模型版本)）/g, '')
    .replace(/ · (?:Standard clean edition|Models included|Standard)(?=")/g, '')
    .replaceAll('常规纯净版不含伴奏分离模型，可在「音频工具」中按需下载。', '已内置 MDX KARA、SCNet · MUSDB18 和运行组件，首次使用一键伴奏即可离线处理。')
    .replaceAll('内置版含 MDX KARA，首次配置推理环境需联网。', '其他模型可在「音频工具」中按需下载。')
    .replaceAll('The standard clean edition does not include separation models. Download them on demand in Audio Tools.',
      'MDX KARA, SCNet MUSDB18 and ONNX Runtime are included. One-click accompaniment works offline from the first use.')
    .replaceAll('The bundled edition includes MDX KARA. Initial runtime setup requires an internet connection.',
      'Download other models as needed in Audio Tools.')
    .replaceAll('官网 Windows 和 macOS 可按下载选项的模型标注选择内置版，纯净版可在音频工具中联网下载所需模型。',
      'Windows 和 macOS 各版本均可离线使用一键伴奏。其他模型可在「音频工具」中按需下载。')
    .replaceAll('For Windows and macOS, check the model labels on the download options. With the standard edition, download the required model in Audio Tools while online.',
      'All Windows and macOS installers support offline accompaniment. Download other models as needed in Audio Tools.')
    .replace(/(assets\/js\/(?:translations|interior-copy)\.js\?v=)[^"]+/g, `$1${version}`);
}
