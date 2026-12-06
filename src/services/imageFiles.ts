/** 图片文件通用处理：本地持久化前统一压缩，避免 storage 被原图占满 */

export const MAX_IMAGE_SIZE = 10 * 1024 * 1024

export function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.readAsDataURL(file)
  })
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('图片解码失败'))
    image.src = src
  })
}

/** 压缩到最长边 1280px；小图直接保留原格式，无法解码的类型（如 HEIC）保留原图 */
export async function compressImage(file: File): Promise<string> {
  const original = await readAsDataUrl(file)
  try {
    const image = await loadImage(original)
    const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight))
    if (scale === 1 && original.length < 240 * 1024) return original
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) return original
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.75)
  } catch {
    return original
  }
}
