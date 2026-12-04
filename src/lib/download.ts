/**
 * Hand the user a generated file. There's no "save file" API for this: we
 * put the content in a Blob, give it a temporary object URL, and click an
 * <a download> link pointing at it, the standard way to do it.
 */
export function downloadFile(content: string | Blob, fileName: string, type: string) {
  const url = URL.createObjectURL(typeof content === 'string' ? new Blob([content], { type }) : content)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  // The object URL keeps the Blob in memory until revoked.
  URL.revokeObjectURL(url)
}
