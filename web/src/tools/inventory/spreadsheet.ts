import { strToU8, zipSync } from 'fflate'
import type { InventoryItem } from './model'

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const COLUMNS = [
  ['ID', 'id', 'text'],
  ['Item', 'name', 'text'],
  ['Category', 'category', 'text'],
  ['Room', 'room', 'text'],
  ['Storage location', 'location', 'text'],
  ['Lot', 'lot', 'text'],
  ['Catalog number', 'catalogNumber', 'text'],
  ['CAS number', 'casNumber', 'text'],
  ['Supplier', 'supplier', 'text'],
  ['SDS link', 'sdsUrl', 'text'],
  ['In stock', 'amount', 'number'],
  ['Unit', 'unit', 'text'],
  ['Reorder point', 'reorderPoint', 'number'],
  ['Expiry date', 'expiry', 'text'],
  ['Notes', 'notes', 'text'],
  ['Archived', 'archived', 'text'],
] as const

const XLSX_FILES = [
  '[Content_Types].xml',
  '_rels/.rels',
  'xl/workbook.xml',
  'xl/_rels/workbook.xml.rels',
  'xl/worksheets/sheet1.xml',
]

function xmlEscape(value: string): string {
  const validXmlText = Array.from(value).filter(character => {
    const point = character.codePointAt(0) ?? 0
    return point === 0x9 || point === 0xa || point === 0xd
      || (point >= 0x20 && point <= 0xd7ff)
      || (point >= 0xe000 && point <= 0xfffd)
      || (point >= 0x10000 && point <= 0x10ffff)
  }).join('')
  return validXmlText
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function columnName(value: number): string {
  let column = ''
  let index = value
  while (index > 0) {
    const digit = (index - 1) % 26
    column = String.fromCharCode(65 + digit) + column
    index = Math.floor((index - 1) / 26)
  }
  return column
}

function textCell(reference: string, value: string): string {
  return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`
}

function numericCell(reference: string, value: number): string {
  return `<c r="${reference}"><v>${Number.isFinite(value) ? String(value) : '0'}</v></c>`
}

function worksheetXml(items: InventoryItem[]): string {
  const rows = [
    `<row r="1">${COLUMNS.map(([title], index) => textCell(`${columnName(index + 1)}1`, title)).join('')}</row>`,
    ...items.map((item, rowIndex) => {
      const row = rowIndex + 2
      return `<row r="${row}">${COLUMNS.map(([, key, type], index) => {
        const reference = `${columnName(index + 1)}${row}`
        if (type === 'number') return numericCell(reference, Number(item[key]))
        const value = key === 'archived' ? (item.archived ? 'Yes' : 'No') : String(item[key])
        return textCell(reference, value)
      }).join('')}</row>`
    }),
  ]
  const lastColumn = columnName(COLUMNS.length)
  const lastRow = items.length + 1
  const widths = COLUMNS.map(([title], index) => {
    const width = title === 'ID' ? 38 : title === 'Notes' || title === 'SDS link' ? 34 : 18
    return `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`
  }).join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<dimension ref="A1:${lastColumn}${lastRow}"/>` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<sheetFormatPr defaultRowHeight="18"/><cols>${widths}</cols><sheetData>${rows.join('')}</sheetData>` +
    `<autoFilter ref="A1:${lastColumn}${lastRow}"/>` +
    `</worksheet>`
}

function workbookFiles(items: InventoryItem[]): string[] {
  return [
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Inventory" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    worksheetXml(items),
  ]
}

export function createInventoryWorkbook(items: InventoryItem[]): Blob {
  const contents = workbookFiles(items)
  const archive = Object.fromEntries(XLSX_FILES.map((path, index) => [path, strToU8(contents[index])]))
  const bytes = zipSync(archive, { level: 6, mtime: new Date('1980-01-01T00:00:00.000Z') })
  return new Blob([bytes], { type: XLSX_MIME })
}
