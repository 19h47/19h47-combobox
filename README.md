[![](https://img.shields.io/npm/v/@19h47/combobox)](https://www.npmjs.com/package/@19h47/combobox)
[![](https://img.shields.io/npm/dm/@19h47/combobox)](https://www.npmjs.com/package/@19h47/combobox)

# @19h47/combobox

Editable **combobox with list autocomplete** (manual selection), aligned with the [W3C APG pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-autocomplete-list/). HTML remains the source of truth for roles and ARIA; the library orchestrates keyboard behaviour, popup visibility, and `aria-activedescendant`.

## Install

```
pnpm add @19h47/combobox
```

## HTML

Provide a labelled text field and a listbox popup. An open button is optional (useful on touch); keep it out of the tab order with `tabindex="-1"`.

```html
<label for="monster">Monster</label>
<div class="combobox">
	<input
		id="monster"
		type="text"
		role="combobox"
		aria-autocomplete="list"
		aria-expanded="false"
		aria-controls="monster-listbox"
		autocomplete="off"
	/>
	<button
		type="button"
		tabindex="-1"
		aria-label="Monsters"
		aria-controls="monster-listbox"
		aria-expanded="false"
	>
		▼
	</button>
	<ul id="monster-listbox" role="listbox" aria-label="Monsters" hidden></ul>
</div>
```

## JavaScript

```javascript
import Combobox from '@19h47/combobox';

const $input = document.querySelector('#monster');
const $listbox = document.querySelector('#monster-listbox');
const $button = document.querySelector('button[aria-controls="monster-listbox"]');

const combobox = new Combobox($input, $listbox, {
	button: $button,
	search: input => {
		if (input.length < 1) {
			return monsters;
		}

		return monsters.filter(name => name.toLowerCase().startsWith(input.toLowerCase()));
	},
});

combobox.init();
```

`search` may return an array or a `Promise` (e.g. `fetch`). Stale responses from slower requests are ignored.

## Keyboard Support

| Key | Function |
| --- | --- |
| `↓` | Opens the listbox (if needed) and moves visual focus to the first / next option. |
| `Alt` + `↓` | Opens the listbox without selecting an option. |
| `↑` | Opens the listbox (if needed) and moves visual focus to the last / previous option. |
| `Enter` | Accepts the focused option, or closes the listbox. |
| `Escape` | Closes the listbox; if already closed, clears the textbox. |
| `Home` / `End` / `←` / `→` | When an option has visual focus, returns editing to the textbox. |
| Click on input or button | Toggles the listbox. |

DOM focus stays on the textbox; the active option is exposed with `aria-activedescendant`.

## Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `search` | `(value: string) => string[] \| Promise<string[]>` | — | **Required.** Returns suggestions for the current input. |
| `autoselect` | `boolean` | `false` | When `true`, highlights the first suggestion (list autocomplete with automatic selection). |
| `button` | `HTMLButtonElement \| null` | `null` | Optional open button; `aria-expanded` is kept in sync. |
| `setValue` | `(input, value) => void` | sets `input.value` | How a chosen option is written into the field. |
| `getValue` | `(result, props) => string` | `<li ${props}>…</li>` | HTML for each option. Prefer plain text labels; sanitize if `result` is untrusted. |

## Methods

| Method | Description |
| --- | --- |
| `init()` | Bind events and collapse the listbox. |
| `destroy()` | Remove listeners and cancel in-flight searches. |
| `show()` / `hide()` | Open or close the listbox. |

## Events

Dispatched on the combobox **input** as bubbling `CustomEvent`s:

| Event | `detail` | When |
| --- | --- | --- |
| `Combobox.loading` | — | Before `search` resolves. |
| `Combobox.loaded` | — | After a non-stale `search` resolves. |
| `Combobox.update` | `{ results, selectedIndex, value }` | After the listbox DOM is redrawn. |
| `Combobox.submit` | `{ selectedResult }` | When an option is chosen (Enter, click, or Tab with visual focus). |

```javascript
$input.addEventListener('Combobox.submit', event => {
	console.log(event.detail.selectedResult);
});

$input.addEventListener('Combobox.update', event => {
	console.log(event.detail);
});
```

## Sync classes

The library does not ship styles. It toggles:

| Class | Element | When |
| --- | --- | --- |
| `is-active` | listbox | Popup is open (`aria-expanded="true"`). |
| `is-loading` | input + listbox | While `search` is in flight. |

Hide the popup by default, for example:

```css
ul[role='listbox'] {
	display: none;
}

ul[role='listbox'].is-active {
	display: block;
}
```

## Example

Interactive demo (AD&D 2e bestiary, local + async `fetch`): [19h47.github.io/19h47-combobox](https://19h47.github.io/19h47-combobox/).

Run tests with `pnpm test`.

## References

- [Editable Combobox With List Autocomplete Example](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-autocomplete-list/)
- [Combobox Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)
