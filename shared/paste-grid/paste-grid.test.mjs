import assert from 'node:assert/strict'
import test from 'node:test'
import { parseGrid, serializeGrid } from './paste-grid.js'

test('preserves TSV cell whitespace, blank cells, and trailing rows', () => {
  const text = 'Sample ID\tGroup\tNotes\n007\t Control \t\n00 A\t\tkept\n'
  const rows = parseGrid(text)
  assert.deepEqual(rows, [
    ['Sample ID', 'Group', 'Notes'],
    ['007', ' Control ', ''],
    ['00 A', '', 'kept'],
    [''],
  ])
  assert.equal(serializeGrid(rows), text)
})

test('parses CSV quotes and converts losslessly to editable TSV', () => {
  const rows = parseGrid('"Sample, ID",RNA,Stock\n"A ""quoted"" sample",50,\nB," x ",5')
  assert.deepEqual(rows, [
    ['Sample, ID', 'RNA', 'Stock'],
    ['A "quoted" sample', '50', ''],
    ['B', ' x ', '5'],
  ])
  assert.deepEqual(parseGrid(serializeGrid(rows)), rows)
})

test('preserves embedded newlines and tabs through serialization', () => {
  const rows = [['A', 'line 1\nline 2'], ['B', 'tab\tinside']]
  assert.deepEqual(parseGrid(serializeGrid(rows)), rows)
})

test('does not coerce IDs or formulas', () => {
  const rows = parseGrid('001\t=SUM(1)\t1e3\n00 A\tinvalid\t')
  assert.deepEqual(rows, [['001', '=SUM(1)', '1e3'], ['00 A', 'invalid', '']])
})
test('tabs in an Excel row outrank punctuation in its values', () => {
  const values = [['AC, BC, DC', '017'], ['ID,01', '005']]
  assert.deepEqual(parseGrid(serializeGrid(values)), values)
})

test('rejects a broken Excel quote before it can consume later rows', () => {
  assert.throws(() => parseGrid('S1\t"unterminated\nS2\t2', true), /B1/)
  assert.deepEqual(parseGrid('S1\t"line one\nline two"\nS2\t2', true), [['S1','line one\nline two'],['S2','2']])
})
test('keeps a comma inside a single-column record on reopen', () => {
  assert.deepEqual(parseGrid(serializeGrid([['ID,01'],['ID,02']])), [['ID,01'],['ID,02']])
})
