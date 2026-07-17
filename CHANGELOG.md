# Changelog

## 2.0.0

Accessible editable combobox with list autocomplete (W3C APG). HTML is the source of truth; the library orchestrates interaction state only.

### Breaking

- Rename `writeValue` → `write`, `renderOption` → `render`
- Stop inventing / repairing incomplete markup (listbox `id`, option `id`s, ARIA roles stay in HTML)
- Clear `aria-activedescendant` with `removeAttribute` (no empty string)
- Managed option ids: `{listboxId}-option-{n}`

### Added

- `mode: 'managed' | 'external'`
- `selectMode: 'value' | 'custom'`
- `debounce`, `minLength`, `openOnEmpty`
- `search(value, { signal })` with abort of stale requests
- Events: `combobox:loading` | `loaded` | `update` | `submit` | `empty` (`EVENTS` export)
- `aria-busy` on the listbox while searching
- Optional button auto-discovery via `aria-controls` (space-separated ids supported)
- Keyboard module aligned with APG list autocomplete

### Fixed

- `openOnEmpty` keeps `aria-expanded` in sync with a **visible** listbox
- Option id collisions across multiple comboboxes on the same page
- Invalid `aria-activedescendant` when an option has no `id`
