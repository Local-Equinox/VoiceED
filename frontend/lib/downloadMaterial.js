export function downloadMaterial(blob, material) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const extension = material.file_url.split('?')[0].split('.').pop();
  link.href = url;
  link.download = material.filename || `${material.title}.${extension}`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
