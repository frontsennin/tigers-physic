const hasExtension = (url: string, pattern: RegExp) =>
  pattern.test(url.split('?')[0])

export function isImageUrl(url: string): boolean {
  return hasExtension(url, /\.(jpe?g|png|webp|gif)$/i)
}

export function isVideoUrl(url: string): boolean {
  return hasExtension(url, /\.(mp4|webm|mov|m4v)$/i)
}
