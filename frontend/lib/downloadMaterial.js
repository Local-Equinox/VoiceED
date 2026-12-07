export function getMaterialExtension(material) {
  for (const name of [material.filename, material.file_url]) {
    if (typeof name !== 'string') continue;
    const extension = name.split(/[?#]/, 1)[0].match(/\.([a-z0-9]+)$/i);
    if (extension) return extension[1].toLowerCase();
  }
  return '';
}

export function downloadMaterial(blob, material) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const extension = getMaterialExtension(material);
  link.href = url;
  link.download = material.filename || [material.title, extension].filter(Boolean).join('.');
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
