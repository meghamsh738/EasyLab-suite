import type { InventoryItem } from './model'
import shelfAll from './art/shelf-all.svg'
import shelfChemicals from './art/shelf-chemicals.svg'
import shelfConsumables from './art/shelf-consumables.svg'
import shelfCold from './art/shelf-cold.svg'
import shelfLab from './art/shelf-lab.svg'
import shelfSurgery from './art/shelf-surgery.svg'
import stockAmber from './art/stock-amber.svg'
import stockAqua from './art/stock-aqua.svg'
import stockBoxCoral from './art/stock-box-coral.svg'
import stockBoxMint from './art/stock-box-mint.svg'
import stockPowderJar from './art/stock-powder-jar.svg'
import stockTape from './art/stock-tape.svg'
import stockSlides from './art/stock-slides.svg'
import stockRose from './art/stock-rose.svg'

type BookmarkKind = 'category' | 'room'
type ShortcutIllustrationProps = { icon: string; kind: BookmarkKind }
type ItemIllustrationProps = { item: InventoryItem }

const shortcutArt: Record<string, string> = {
  chemicals: shelfChemicals,
  supplies: shelfConsumables,
  'surgery-cart': shelfSurgery,
  freezer: shelfCold,
  room: shelfLab,
  clipboard: shelfChemicals,
  folder: shelfAll,
  shelf: shelfAll,
}

function SvgArtwork({ src }: { src: string }) {
  return <img className="li-original-art" src={src} alt="" draggable={false} />
}

export function ShortcutIllustration({ icon, kind }: ShortcutIllustrationProps) {
  const src = shortcutArt[icon] ?? (kind === 'room' ? shelfLab : shelfAll)
  return <SvgArtwork src={src} />
}

function stableVariant(id: string): number {
  let value = 0
  for (let index = 0; index < id.length; index += 1) value = (value * 31 + id.charCodeAt(index)) >>> 0
  return value % 2
}

export function ItemIllustration({ item }: ItemIllustrationProps) {
  const category = item.category.trim().toLocaleLowerCase()
  const room = item.room.trim().toLocaleLowerCase()
  const unit = item.unit.trim().toLocaleLowerCase()
  const variant = stableVariant(item.id)
  const isSupply = /consum|suppl|packag|dispos/.test(category) || /^(box|boxes|pack|packs|pcs|pc)$/.test(unit)
  const isPowder = /powder|solid/.test(category) || /^(g|mg|kg|gram|grams)$/.test(unit)
  const isBiologic = /antibod|protein|serum|enzyme|biologic/.test(category)
  const isCold = /cold|freezer|fridge|refrigerat/.test(room)

  if (/\btape\b/i.test(item.name)) return <SvgArtwork src={stockTape} />
  if (/\bslides?\b/i.test(item.name)) return <SvgArtwork src={stockSlides} />
  if (/\bwater\b/i.test(item.name)) return <SvgArtwork src={stockAqua} />
  if (isSupply) return <SvgArtwork src={variant ? stockBoxCoral : stockBoxMint} />
  if (isPowder) return <SvgArtwork src={stockPowderJar} />
  if (isBiologic || isCold) return <SvgArtwork src={variant ? stockRose : stockAqua} />
  if (/chem|reagent|buffer|solution/.test(category)) return <SvgArtwork src={variant ? stockAqua : stockAmber} />
  return <SvgArtwork src={variant ? stockBoxCoral : stockAmber} />
}
