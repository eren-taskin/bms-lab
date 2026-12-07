/** SVG grafigi PNG olarak indirir. Stiller CSS'ten okunup kopyaya gomulur. */

const STYLE_PROPS = [
  'fill',
  'stroke',
  'stroke-width',
  'stroke-dasharray',
  'stroke-linejoin',
  'font-size',
  'font-family',
  'font-weight',
  'font-variant-numeric',
]

const TR: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }

/** Ornek: ("kosu-surus-sarj-20261207-120000", "Paket gerilimi") -> "kosu-surus-sarj-20261207-120000-paket-gerilimi.png" */
export function pngFileName(base: string, title: string): string {
  const slug = title
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşü]/g, (c) => TR[c])
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `${base}-${slug}.png`
}

function inlineStyles(source: SVGSVGElement): SVGSVGElement {
  const clone = source.cloneNode(true) as SVGSVGElement
  const from = source.querySelectorAll('*')
  const to = clone.querySelectorAll('*')
  from.forEach((el, i) => {
    const cs = getComputedStyle(el)
    const target = to[i] as SVGElement
    for (const p of STYLE_PROPS) target.style.setProperty(p, cs.getPropertyValue(p))
  })
  // Fare katmani ve gorunmez hedef PNG'ye girmez.
  clone.querySelectorAll('.hover, rect').forEach((n) => n.remove())
  return clone
}

export async function svgToPng(svg: SVGSVGElement, title: string, scale = 2): Promise<Blob> {
  const { width, height } = svg.viewBox.baseVal
  const clone = inlineStyles(svg)
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('width', String(width))
  clone.setAttribute('height', String(height))
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`
  await img.decode()

  const header = 28
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = (height + header) * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Tuval açılamadı.')
  const root = getComputedStyle(document.documentElement)
  ctx.scale(scale, scale)
  ctx.fillStyle = root.getPropertyValue('--surface').trim() || '#ffffff'
  ctx.fillRect(0, 0, width, height + header)
  ctx.fillStyle = root.getPropertyValue('--text').trim() || '#191919'
  ctx.font = `600 14px ${getComputedStyle(svg).fontFamily}`
  ctx.fillText(title, 8, 19)
  ctx.drawImage(img, 0, header, width, height)

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG üretilemedi.'))), 'image/png'),
  )
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
