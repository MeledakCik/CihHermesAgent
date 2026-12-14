import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, ChevronDown, Search } from 'lucide-react'

export type SelectOption = { value: string; label: string; description?: string; disabled?: boolean }

export function AppSelect({ value, options, onChange, ariaLabel, className = '', icon: Icon, searchable = false, allowCustomValue = false, searchPlaceholder = 'Cari…' }: {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  ariaLabel: string
  className?: string
  icon?: React.ComponentType<{ size?: number }>
  searchable?: boolean
  allowCustomValue?: boolean
  searchPlaceholder?: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const selected = options.find((option) => option.value === value)
  const filtered = options.filter((option) => `${option.label} ${option.description || ''}`.toLowerCase().includes(query.trim().toLowerCase()))
  const customQuery = query.trim()
  const validCustom = allowCustomValue && /^[A-Za-z0-9][A-Za-z0-9_.:/+-]{0,159}$/.test(customQuery) && !options.some((option) => option.value === customQuery)

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(false); triggerRef.current?.focus() }
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    const list=rootRef.current?.querySelector<HTMLElement>('.app-select-options')
    const keepVisible=new ResizeObserver(()=>{
      const row=list?.querySelector<HTMLButtonElement>('[role="option"]:focus')
      if(row)row.scrollIntoView({block:'nearest',behavior:'instant'})
    })
    if(list)keepVisible.observe(list)
    const focusFrame = requestAnimationFrame(() => {
      const target = searchable
        ? rootRef.current?.querySelector<HTMLInputElement>('.app-select-search input')
        : rootRef.current?.querySelector<HTMLButtonElement>('[role="option"][aria-selected="true"]:not(:disabled)')
          ?? rootRef.current?.querySelector<HTMLButtonElement>('[role="option"]:not(:disabled)')
      target?.focus({preventScroll:true})
      if(!searchable)target?.scrollIntoView({block:'nearest',behavior:'instant'})
    })
    return () => {
      keepVisible.disconnect()
      cancelAnimationFrame(focusFrame)
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open, searchable])

  const choose = (next: string) => {
    onChange(next)
    setOpen(false)
    setQuery('')
    triggerRef.current?.focus()
  }

  const moveFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const rows = Array.from(rootRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]:not(:disabled)') || [])
    if (!rows.length) return
    event.preventDefault()
    const current = rows.indexOf(document.activeElement as HTMLButtonElement)
    const next = event.key === 'ArrowDown' ? (current + 1) % rows.length : (current <= 0 ? rows.length - 1 : current - 1)
    rows[next]?.focus()
  }

  return <div className={`app-select ${className}`} ref={rootRef} onKeyDown={moveFocus}>
    <button ref={triggerRef} type="button" className="app-select-trigger" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} title={selected?.label || ariaLabel} onClick={() => { setQuery(''); setOpen((current) => !current) }} onKeyDown={(event) => { if (event.key === 'ArrowDown' && !open) { event.preventDefault(); setOpen(true) } }}>
      {Icon && <Icon size={14} />}
      <span className="app-select-value">{selected?.label || value || 'Pilih…'}</span>
      <ChevronDown size={12} />
    </button>
    {open && <div className="app-select-menu" role="listbox" aria-label={ariaLabel}>
      {searchable && <label className="app-select-search"><Search size={13} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={searchPlaceholder} aria-label={`Cari ${ariaLabel.toLowerCase()}`} /></label>}
      <div className="app-select-options">
        {filtered.map((option) => <button key={option.value} type="button" role="option" aria-selected={option.value === value} className="app-select-option" disabled={option.disabled} onClick={() => choose(option.value)}>
          <span><b>{option.label}</b>{option.description && <small>{option.description}</small>}</span>
          {option.value === value && <Check size={14} />}
        </button>)}
        {validCustom && <button type="button" role="option" aria-selected={false} className="app-select-option custom-option" onClick={() => choose(customQuery)}><span><b>Gunakan model “{customQuery}”</b><small>ID model harus didukung provider yang dipilih.</small></span><ArrowRight size={14} /></button>}
        {!filtered.length && !validCustom && <div className="app-select-empty">Tidak ada pilihan yang cocok.</div>}
      </div>
    </div>}
  </div>
}
