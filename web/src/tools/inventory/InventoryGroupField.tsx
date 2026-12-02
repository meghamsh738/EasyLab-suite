import { useId, useRef } from 'react'
import type { InventoryBookmark } from './model'

type Props = {
  label: 'Category' | 'Room'
  value: string
  options: InventoryBookmark[]
  onChange: (value: string) => void
}

export function InventoryGroupField({ label, value, options, onChange }: Props) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const choices = useRef<HTMLDetailsElement>(null)
  const category = label === 'Category'
  return <div className="li-field">
    <label htmlFor={id} className="li-field-label">{label}<span className="li-required" aria-hidden="true">Required</span></label>
    <input id={id} ref={input} required value={value} onChange={event => onChange(event.currentTarget.value)}
      maxLength={category ? 60 : 120} placeholder={category ? 'e.g. Chemicals' : 'e.g. Surgery room'} />
    {options.length > 0 && <details ref={choices} className="li-saved-names">
      <summary>{category ? 'Choose a saved category' : 'Choose a saved room'}</summary>
      <div>{options.map(option => <button key={option.id} type="button" onClick={() => {
        onChange(option.name)
        if (choices.current) choices.current.open = false
        input.current?.focus()
      }}>{option.name}</button>)}</div>
    </details>}
  </div>
}
