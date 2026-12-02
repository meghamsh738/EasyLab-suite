import { ANNOTATION_COLORS, MAX_EXPORT_MARGIN_PX, type GelAnnotation, type GelSourceImage } from './types'

const HEADER_ROW_HEIGHT = 48
const CREDIT_FOOTER_HEIGHT = 58

export type GelExportGeometry = { width: number; height: number; marginPx: number; headerHeight: number; footerHeight: number }

function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = url
  return image.decode().then(() => image)
}

function roundRectPath(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  const r = Math.min(radius, width / 2, height / 2)
  context.beginPath()
  context.moveTo(x + r, y)
  context.lineTo(x + width - r, y)
  context.quadraticCurveTo(x + width, y, x + width, y + r)
  context.lineTo(x + width, y + height - r)
  context.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
  context.lineTo(x + r, y + height)
  context.quadraticCurveTo(x, y + height, x, y + height - r)
  context.lineTo(x, y + r)
  context.quadraticCurveTo(x, y, x + r, y)
  context.closePath()
}

function wrapText(context: CanvasRenderingContext2D, value: string, maxWidth: number): string[] {
  const words = value.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line)
      line = word
    } else {
      line = candidate
    }
  }
  if (line) lines.push(line)
  return lines
}

function roundedFileStem(fileName: string): string {
  const stem = fileName.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '')
  return (stem || 'gel-image').slice(0, 80)
}

export function labeledPngName(fileName: string): string {
  return `${roundedFileStem(fileName)}-labeled.png`
}

export function getGelExportGeometry(source: GelSourceImage, annotations: GelAnnotation[], marginPx = 0): GelExportGeometry {
  const safeMargin = Math.max(0, Math.min(MAX_EXPORT_MARGIN_PX, Math.round(marginPx)))
  const headerHeight = annotations.some(annotation => annotation.kind === 'lane') ? HEADER_ROW_HEIGHT : 0
  const footerHeight = source.credit ? CREDIT_FOOTER_HEIGHT : 0
  return {
    width: source.width + safeMargin * 2,
    height: source.height + safeMargin * 2,
    marginPx: safeMargin,
    headerHeight,
    footerHeight,
  }
}

type LabelBox = { x: number; y: number; width: number; height: number }

function layoutBandLabel(
  context: CanvasRenderingContext2D,
  annotation: GelAnnotation,
  source: GelSourceImage,
  geometry: GelExportGeometry,
): { box: LabelBox; rows: Array<{ text: string; font: string; height: number }>; fontSize: number; padding: number } {
  const fontSize = Math.max(16, Math.min(72, source.height * 0.032))
  const lineGap = fontSize * 0.16
  const padding = fontSize * 0.48
  const maxWidth = Math.min(source.width * 0.44, Math.max(150, fontSize * 18))
  const titleFont = `600 ${fontSize}px "IBM Plex Sans", sans-serif`
  const detailFont = `500 ${fontSize * 0.76}px "IBM Plex Sans", sans-serif`
  const noteFont = `400 ${fontSize * 0.68}px "IBM Plex Sans", sans-serif`
  const rows: Array<{ text: string; font: string; height: number }> = []

  context.font = titleFont
  rows.push({ text: annotation.label, font: titleFont, height: fontSize * 1.18 })
  if (annotation.bandSize.trim()) {
    context.font = detailFont
    rows.push({ text: annotation.bandSize.trim(), font: detailFont, height: fontSize * 0.96 })
  }
  if (annotation.note.trim()) {
    context.font = noteFont
    for (const line of wrapText(context, annotation.note, maxWidth - padding * 2)) {
      rows.push({ text: line, font: noteFont, height: fontSize * 0.88 })
    }
  }

  const boxWidth = Math.min(maxWidth, Math.max(...rows.map(row => {
    context.font = row.font
    return context.measureText(row.text).width
  })) + padding * 2)
  const boxHeight = rows.reduce((height, row) => height + row.height, padding * 2) + lineGap * (rows.length - 1)
  const centerX = annotation.x * source.width + geometry.marginPx
  const centerY = annotation.y * source.height + geometry.marginPx
  const x = Math.min(Math.max(centerX - boxWidth / 2, 0), geometry.width - boxWidth)
  const y = Math.min(Math.max(centerY - boxHeight / 2, 0), geometry.height - boxHeight)
  return { box: { x, y, width: boxWidth, height: boxHeight }, rows, fontSize, padding }
}

function paintLeader(context: CanvasRenderingContext2D, annotation: GelAnnotation, source: GelSourceImage, geometry: GelExportGeometry, box: LabelBox): void {
  if (!annotation.pointer || annotation.kind !== 'band') return
  const anchorX = (annotation.anchorX ?? annotation.x) * source.width + geometry.marginPx
  const anchorY = (annotation.anchorY ?? annotation.y) * source.height + geometry.marginPx
  const centerX = box.x + box.width / 2
  const centerY = box.y + box.height / 2
  const deltaX = anchorX - centerX
  const deltaY = anchorY - centerY
  const absoluteX = Math.abs(deltaX)
  const absoluteY = Math.abs(deltaY)
  if (absoluteX < box.width / 2 + 2 && absoluteY < box.height / 2 + 2) return
  const scale = Math.min(
    absoluteX ? (box.width / 2) / absoluteX : Infinity,
    absoluteY ? (box.height / 2) / absoluteY : Infinity,
    1,
  )
  const edgeX = centerX + deltaX * scale
  const edgeY = centerY + deltaY * scale
  context.save()
  context.beginPath()
  context.moveTo(anchorX, anchorY)
  context.lineTo(edgeX, edgeY)
  context.strokeStyle = ANNOTATION_COLORS[annotation.color].border
  context.lineWidth = Math.max(2, Math.min(6, source.height * 0.0035))
  context.lineCap = 'round'
  context.stroke()
  context.beginPath()
  context.arc(anchorX, anchorY, Math.max(3, source.height * 0.0038), 0, Math.PI * 2)
  context.fillStyle = ANNOTATION_COLORS[annotation.color].border
  context.fill()
  context.restore()
}

function paintBandLabel(context: CanvasRenderingContext2D, annotation: GelAnnotation, layout: ReturnType<typeof layoutBandLabel>): void {
  const { box, rows, fontSize, padding } = layout
  const color = ANNOTATION_COLORS[annotation.color]
  roundRectPath(context, box.x, box.y, box.width, box.height, fontSize * 0.22)
  context.fillStyle = color.background
  context.fill()
  context.lineWidth = Math.max(2, fontSize * 0.075)
  context.strokeStyle = color.border
  context.stroke()

  let rowY = box.y + padding
  context.textBaseline = 'top'
  context.textAlign = 'left'
  context.fillStyle = '#172e35'
  for (const row of rows) {
    context.font = row.font
    context.fillText(row.text, box.x + padding, rowY, box.width - padding * 2)
    rowY += row.height + fontSize * 0.16
  }
}

function paintLaneHeaders(context: CanvasRenderingContext2D, annotations: GelAnnotation[], source: GelSourceImage, geometry: GelExportGeometry): void {
  if (!geometry.headerHeight) return
  const top = geometry.marginPx >= geometry.headerHeight ? geometry.marginPx - geometry.headerHeight : geometry.marginPx
  context.fillStyle = '#f1f5f4'
  context.fillRect(0, top, geometry.width, geometry.headerHeight)
  context.strokeStyle = '#c9d6d3'
  context.lineWidth = Math.max(1, source.width / 1600)
  context.beginPath()
  context.moveTo(0, top + geometry.headerHeight)
  context.lineTo(geometry.width, top + geometry.headerHeight)
  context.stroke()

  const fontSize = Math.max(14, Math.min(32, source.height * 0.03))
  context.font = `600 ${fontSize}px "IBM Plex Sans", sans-serif`
  context.textBaseline = 'middle'
  context.textAlign = 'center'
  for (const annotation of annotations.filter(item => item.kind === 'lane')) {
    const textWidth = context.measureText(annotation.label).width
    const paddingX = fontSize * 0.72
    const boxWidth = Math.min(geometry.width, textWidth + paddingX * 2)
    const boxHeight = fontSize * 1.8
    const centerX = annotation.x * source.width + geometry.marginPx
    const x = Math.min(Math.max(centerX - boxWidth / 2, 0), geometry.width - boxWidth)
    const y = top + (geometry.headerHeight - boxHeight) / 2
    const color = ANNOTATION_COLORS[annotation.color]
    roundRectPath(context, x, y, boxWidth, boxHeight, boxHeight * 0.28)
    context.fillStyle = color.background
    context.fill()
    context.lineWidth = Math.max(1, fontSize * 0.05)
    context.strokeStyle = color.border
    context.stroke()
    context.fillStyle = '#172e35'
    context.fillText(annotation.label, x + boxWidth / 2, y + boxHeight / 2, boxWidth - paddingX * 2)
  }
}

function paintImageCredit(context: CanvasRenderingContext2D, source: GelSourceImage, geometry: GelExportGeometry): void {
  if (!source.credit || !geometry.footerHeight) return
  const top = geometry.marginPx >= geometry.footerHeight
    ? geometry.height - geometry.marginPx
    : geometry.marginPx + source.height - geometry.footerHeight
  const left = geometry.marginPx + 12
  const maxWidth = Math.max(40, geometry.width - geometry.marginPx * 2 - 24)
  const fontSize = Math.max(7, Math.min(11, maxWidth / 80))
  context.fillStyle = '#f1f5f4'
  context.fillRect(0, top, geometry.width, geometry.footerHeight)
  context.strokeStyle = '#c9d6d3'
  context.lineWidth = Math.max(1, source.width / 1600)
  context.beginPath()
  context.moveTo(0, top)
  context.lineTo(geometry.width, top)
  context.stroke()
  context.fillStyle = '#31494a'
  context.font = `500 ${fontSize}px "IBM Plex Sans", sans-serif`
  context.textAlign = 'left'
  context.textBaseline = 'top'
  const lines = [
    `Image: ${source.credit.work} — ${source.credit.author}`,
    `Source: ${source.credit.sourceUrl}`,
    `Licence: ${source.credit.license} (${source.credit.licenseUrl}) · Labels added; shared under ${source.credit.license}.`,
  ]
  let y = top + 8
  for (const text of lines) {
    for (const line of wrapText(context, text, maxWidth)) {
      context.fillText(line, left, y, maxWidth)
      y += fontSize * 1.35
    }
  }
}

export async function renderLabeledPng(source: GelSourceImage, annotations: GelAnnotation[], marginPx = 0): Promise<Blob> {
  const image = await loadImage(source.url)
  const geometry = getGelExportGeometry(source, annotations, marginPx)
  const canvas = document.createElement('canvas')
  canvas.width = geometry.width
  canvas.height = geometry.height

  const context = canvas.getContext('2d')
  if (!context) throw new Error('A PNG image could not be created in this browser.')
  context.fillStyle = '#fff'
  context.fillRect(0, 0, geometry.width, geometry.height)
  context.drawImage(image, geometry.marginPx, geometry.marginPx, source.width, source.height)
  paintLaneHeaders(context, annotations, source, geometry)

  const bandLayouts = annotations.filter(annotation => annotation.kind === 'band').map(annotation => ({
    annotation,
    layout: layoutBandLabel(context, annotation, source, geometry),
  }))
  for (const { annotation, layout } of bandLayouts) paintLeader(context, annotation, source, geometry, layout.box)
  for (const { annotation, layout } of bandLayouts) paintBandLabel(context, annotation, layout)
  paintImageCredit(context, source, geometry)

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob)
      else reject(new Error('The labeled PNG could not be encoded.'))
    }, 'image/png')
  })
}
