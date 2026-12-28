import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { resolveSelectedBusinessCategories } from '../../products/utils/businessCategories.js'
import { sellerChip, sellerFocusRing, sellerInput, sellerModalInput } from './sellerStyles.js'

const ONBOARDING_INPUT_CLASS =
  'w-full min-h-11 cursor-pointer rounded-xl border border-brand-green/10 bg-brand-green/[0.03] px-3 py-2 text-[15px] font-sans font-medium tracking-normal text-brand-green placeholder:font-normal placeholder:text-brand-carmelita/45 transition-colors hover:border-brand-green/20 focus:border-brand-green/35 focus:bg-brand-white disabled:cursor-not-allowed disabled:bg-brand-green/[0.02] disabled:text-brand-carmelita/45 disabled:placeholder:text-brand-carmelita/45'

function normalizeQuery(value) {
  return value.trim().toLowerCase()
}

function onboardingDropdownStyle(rect, filteredCount, dropdownZIndex) {
  const maxHeight = Math.min(288, Math.floor(window.innerHeight * 0.45))
  const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - 12)
  const spaceAbove = Math.max(0, rect.top - 12)
  const estimatedHeight = filteredCount === 0 ? 64 : Math.min(maxHeight, filteredCount * 48 + 12)
  const opensAbove = spaceBelow < estimatedHeight && spaceAbove > spaceBelow
  return {
    position: 'fixed',
    top: opensAbove ? undefined : rect.bottom + 6,
    bottom: opensAbove ? window.innerHeight - rect.top + 6 : undefined,
    left: rect.left,
    width: rect.width,
    maxHeight: Math.max(48, Math.min(maxHeight, opensAbove ? spaceAbove : spaceBelow)),
    zIndex: dropdownZIndex,
  }
}

function bindCategoryDropdownPosition({ inputRef, onboarding, filteredCount, dropdownZIndex, setDropdownStyle }) {
  const updatePosition = () => {
    const input = inputRef.current
    if (!input) return
    const rect = input.getBoundingClientRect()
    if (onboarding) {
      setDropdownStyle(onboardingDropdownStyle(rect, filteredCount, dropdownZIndex))
      return
    }
    setDropdownStyle({
      position: 'fixed',
      top: rect.bottom + 4,
      left: rect.left,
      width: rect.width,
      zIndex: dropdownZIndex,
    })
  }
  updatePosition()
  window.addEventListener('resize', updatePosition)
  window.addEventListener('scroll', updatePosition, true)
  return () => {
    window.removeEventListener('resize', updatePosition)
    window.removeEventListener('scroll', updatePosition, true)
  }
}

export default function CategoryAutocomplete({
  id,
  categories = [],
  value,
  onChange,
  multiple = false,
  placeholder = 'Buscar categoría…',
  disabled = false,
  emptyLabel = 'Sin coincidencias',
  dropdownZIndex = 60,
  useModalInput = false,
  variant = 'default',
  listLabel = 'Categorías',
  inputClassName: inputClassNameOverride,
}) {
  const listId = useId()
  const rootRef = useRef(null)
  const inputRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [queryTouched, setQueryTouched] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [dropdownStyle, setDropdownStyle] = useState(null)

  const onboarding = variant === 'onboarding'
  const resolvedInputClassName = inputClassNameOverride
    || (onboarding ? ONBOARDING_INPUT_CLASS : useModalInput ? sellerModalInput : sellerInput)

  const selectedIds = useMemo(() => {
    if (multiple) return Array.isArray(value) ? value : []
    return value ? [value] : []
  }, [multiple, value])

  const selectedCategories = useMemo(
    () => resolveSelectedBusinessCategories(categories, selectedIds),
    [categories, selectedIds],
  )

  const filteredCategories = useMemo(() => {
    const pool = multiple
      ? categories.filter((category) => !selectedIds.includes(category.id))
      : categories

    const shouldFilter = multiple || queryTouched
    const normalized = shouldFilter ? normalizeQuery(query) : ''

    if (!normalized) return pool
    return pool.filter((category) => category.name.toLowerCase().includes(normalized))
  }, [categories, multiple, query, queryTouched, selectedIds])

  useEffect(() => {
    setActiveIndex(0)
  }, [query, open, filteredCategories.length])

  useEffect(() => {
    if (!open) return undefined
    return bindCategoryDropdownPosition({
      inputRef, onboarding, filteredCount: filteredCategories.length, dropdownZIndex, setDropdownStyle,
    })
  }, [open, dropdownZIndex, onboarding, filteredCategories.length])

  useEffect(() => {
    function handlePointerDown(event) {
      if (!rootRef.current?.contains(event.target)) {
        setOpen(false)
        setQuery('')
        setQueryTouched(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [])

  function openList() {
    if (disabled || categories.length === 0) return
    setOpen(true)
    if (!multiple) {
      setQuery('')
      setQueryTouched(false)
    }
  }

  function selectCategory(category) {
    if (multiple) {
      onChange([...selectedIds, category.id])
      setQuery('')
      inputRef.current?.focus()
      return
    }

    onChange(category.id)
    setQuery('')
    setQueryTouched(false)
    setOpen(false)
    inputRef.current?.blur()
  }

  function removeCategory(categoryId) {
    if (!multiple) return
    onChange(selectedIds.filter((item) => item !== categoryId))
  }

  function handleInputChange(event) {
    setQueryTouched(true)
    setQuery(event.target.value)
    if (!open) setOpen(true)
  }

  function handleKeyDown(event) {
    if (!open && (event.key === 'ArrowDown' || event.key === 'Enter')) {
      event.preventDefault()
      openList()
      return
    }

    if (!open) return

    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      setQuery('')
      setQueryTouched(false)
      return
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((current) => Math.min(current + 1, filteredCategories.length - 1))
      return
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((current) => Math.max(current - 1, 0))
      return
    }

    if (event.key === 'Enter' && filteredCategories[activeIndex]) {
      event.preventDefault()
      selectCategory(filteredCategories[activeIndex])
    }
  }

  const inputValue = multiple
    ? query
    : open
      ? queryTouched
        ? query
        : selectedCategories[0]?.name ?? ''
      : selectedCategories[0]?.name ?? ''

  return (
    <div ref={rootRef} className="relative">
      {multiple && selectedCategories.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {selectedCategories.map((category) => (
            <span key={category.id} className={`inline-flex items-center gap-1 ${sellerChip(true)}`}>
              {category.name}
              <button
                type="button"
                onClick={() => removeCategory(category.id)}
                className="rounded-full p-0.5 text-brand-white/90 touch-manipulation hover:text-brand-white"
                aria-label={`Quitar ${category.name}`}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                  <path d="M3 3l6 6M9 3L3 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && filteredCategories[activeIndex]
              ? `${listId}-option-${filteredCategories[activeIndex].id}`
              : undefined
          }
          value={inputValue}
          onChange={handleInputChange}
          onFocus={(event) => {
            openList()
            if (!multiple && !onboarding) {
              requestAnimationFrame(() => event.target.select())
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled || categories.length === 0}
          readOnly={onboarding}
          className={`${resolvedInputClassName} pr-9 ${sellerFocusRing}`}
          autoComplete="off"
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-brand-carmelita/70">
          <svg
            width="16"
            height="16"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden
            className={onboarding ? `transition-transform duration-200 ${open ? 'rotate-180' : ''}` : ''}
          >
            <path
              fillRule="evenodd"
              d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
              clipRule="evenodd"
            />
          </svg>
        </span>
      </div>

      {open && dropdownStyle && (
        <ul
          id={listId}
          role="listbox"
          aria-label={listLabel}
          style={dropdownStyle}
          className={
            onboarding
              ? 'overflow-y-auto rounded-2xl border border-brand-green/12 bg-brand-white p-1.5 shadow-[0_16px_40px_rgba(89,128,44,0.2)] ring-1 ring-brand-green/5'
              : 'max-h-44 overflow-y-auto rounded-xl border border-brand-green/15 bg-brand-white py-1 shadow-[0_12px_32px_rgba(89,128,44,0.18)]'
          }
        >
          {filteredCategories.length === 0 ? (
            <li className={onboarding ? 'px-3 py-4 text-center text-sm text-brand-carmelita/75' : 'px-3 py-2 text-xs text-brand-carmelita/80'}>
              {emptyLabel}
            </li>
          ) : (
            filteredCategories.map((category, index) => {
              const active = index === activeIndex
              const selected = selectedIds.includes(category.id)
              return (
                <li
                  key={category.id}
                  id={`${listId}-option-${category.id}`}
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectCategory(category)}
                  className={
                    onboarding
                      ? `flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-[0.95rem] touch-manipulation transition-colors ${
                        active
                          ? 'bg-brand-green/[0.08] text-brand-green'
                          : 'text-brand-carmelita hover:bg-brand-yellow/15'
                      } ${selected ? 'font-semibold text-brand-green' : 'font-medium'}`
                      : `cursor-pointer px-3 py-2 text-sm touch-manipulation ${
                        active ? 'bg-brand-green/10 text-brand-green' : 'text-brand-green'
                      } ${selected ? 'font-semibold' : ''}`
                  }
                >
                  <span>{category.name}</span>
                  {onboarding && selected ? (
                    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <path d="m5 10 3.2 3.2L15.5 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : null}
                </li>
              )
            })
          )}
        </ul>
      )}
    </div>
  )
}
