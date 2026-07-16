import { afterEach, describe, expect, it, vi } from 'vitest';
import Combobox from './Combobox';

const monsters = ['Beholder', 'Bugbear', 'Mind Flayer'];

const createCombobox = ({
	autocomplete = 'list',
	withButton = false,
	search,
}: {
	autocomplete?: string;
	withButton?: boolean;
	search?: (input: string) => string[] | Promise<string[]>;
} = {}) => {
	const $input = document.createElement('input');
	$input.setAttribute('role', 'combobox');
	$input.setAttribute('aria-autocomplete', autocomplete);
	$input.setAttribute('aria-expanded', 'false');
	$input.setAttribute('aria-controls', 'listbox');

	const $listbox = document.createElement('ul');
	$listbox.id = 'listbox';
	$listbox.setAttribute('role', 'listbox');
	$listbox.setAttribute('aria-label', 'Monsters');

	monsters.forEach((label, index) => {
		const option = document.createElement('li');
		option.setAttribute('role', 'option');
		option.setAttribute('aria-posinset', String(index + 1));
		option.textContent = label;
		$listbox.appendChild(option);
	});

	let $button: HTMLButtonElement | null = null;

	if (withButton) {
		$button = document.createElement('button');
		$button.type = 'button';
		$button.tabIndex = -1;
		$button.setAttribute('aria-label', 'Monsters');
		$button.setAttribute('aria-controls', 'listbox');
		$button.setAttribute('aria-expanded', 'false');
		document.body.append($button);
	}

	document.body.append($input, $listbox);

	const combobox = new Combobox($input, $listbox, {
		button: $button,
		search:
			search ??
			(input =>
				input.length < 1
					? monsters
					: monsters.filter(name => name.toLowerCase().startsWith(input.toLowerCase()))),
	});

	combobox.init();

	return { $input, $listbox, $button, combobox };
};

const press = ($input: HTMLInputElement, key: string, init: KeyboardEventInit = {}) => {
	$input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));
};

describe('Combobox (APG list autocomplete)', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('binds keyboard handlers for aria-autocomplete="list"', () => {
		const { $input, combobox } = createCombobox();

		expect($input.getAttribute('aria-expanded')).toBe('false');
		expect(combobox.expanded).toBe(false);
	});

	it('opens on textbox click and closes on a second click', async () => {
		const { $input, combobox } = createCombobox();

		$input.dispatchEvent(new MouseEvent('click', { bubbles: true }));

		await vi.waitFor(() => {
			expect(combobox.expanded).toBe(true);
			expect(combobox.selectedIndex).toBe(-1);
		});

		$input.dispatchEvent(new MouseEvent('click', { bubbles: true }));

		await vi.waitFor(() => {
			expect(combobox.expanded).toBe(false);
		});
	});

	it('toggles via the optional button and syncs aria-expanded', async () => {
		const { $input, $listbox, $button, combobox } = createCombobox({ withButton: true });

		$input.focus();
		$button!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
		$button!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

		await vi.waitFor(() => {
			expect(combobox.expanded).toBe(true);
			expect($button!.getAttribute('aria-expanded')).toBe('true');
			expect($input.getAttribute('aria-expanded')).toBe('true');
			expect($listbox.classList.contains('is-active')).toBe(true);
			expect($listbox.hasAttribute('hidden')).toBe(false);
		});

		$button!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
		$button!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

		await vi.waitFor(() => {
			expect(combobox.expanded).toBe(false);
			expect($button!.getAttribute('aria-expanded')).toBe('false');
		});
	});

	it('auto-discovers a button via aria-controls when button is omitted', async () => {
		const $input = document.createElement('input');
		$input.setAttribute('role', 'combobox');
		$input.setAttribute('aria-autocomplete', 'list');

		const $listbox = document.createElement('ul');
		$listbox.id = 'listbox-auto';
		$listbox.setAttribute('role', 'listbox');

		const $button = document.createElement('button');
		$button.type = 'button';
		$button.setAttribute('aria-controls', 'listbox-auto');
		$button.setAttribute('aria-expanded', 'false');

		document.body.append($input, $button, $listbox);

		const combobox = new Combobox($input, $listbox, {
			search: () => monsters,
		});
		combobox.init();

		expect(combobox.$button).toBe($button);

		$button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

		await vi.waitFor(() => expect(combobox.expanded).toBe(true));
	});

	it('dispatches CustomEvents on the input', async () => {
		const { $input, combobox } = createCombobox();
		const updates: unknown[] = [];
		const submits: unknown[] = [];

		$input.addEventListener('Combobox.update', event => {
			updates.push((event as CustomEvent).detail);
		});
		$input.addEventListener('Combobox.submit', event => {
			submits.push((event as CustomEvent).detail);
		});

		press($input, 'ArrowDown');
		await vi.waitFor(() => expect(combobox.selectedIndex).toBe(0));

		press($input, 'Enter');

		expect(submits).toEqual([{ selectedResult: 'Beholder' }]);
		expect(updates.length).toBeGreaterThan(0);
	});

	it('filters results on input and opens the listbox', async () => {
		const { $input, $listbox, combobox } = createCombobox();

		$input.value = 'B';
		$input.dispatchEvent(new Event('input', { bubbles: true }));

		await vi.waitFor(() => {
			expect(combobox.results).toEqual(['Beholder', 'Bugbear']);
			expect($input.getAttribute('aria-expanded')).toBe('true');
			expect($listbox.classList.contains('is-active')).toBe(true);
			expect($input.getAttribute('aria-activedescendant')).toBe('');
		});
	});

	it('ignores stale async search results', async () => {
		let resolveSlow: ((value: string[]) => void) | undefined;
		let call = 0;

		const { $input, combobox } = createCombobox({
			search: () => {
				call += 1;

				if (1 === call) {
					return new Promise(resolve => {
						resolveSlow = resolve;
					});
				}

				return Promise.resolve(['Mind Flayer']);
			},
		});

		$input.value = 'B';
		$input.dispatchEvent(new Event('input', { bubbles: true }));

		$input.value = 'M';
		$input.dispatchEvent(new Event('input', { bubbles: true }));

		await vi.waitFor(() => expect(combobox.results).toEqual(['Mind Flayer']));

		resolveSlow?.(['Beholder', 'Bugbear']);
		await Promise.resolve();

		expect(combobox.results).toEqual(['Mind Flayer']);
	});

	it('opens on ArrowDown and moves visual focus to the first option', async () => {
		const { $input, combobox } = createCombobox();

		press($input, 'ArrowDown');

		await vi.waitFor(() => {
			expect(combobox.expanded).toBe(true);
			expect(combobox.selectedIndex).toBe(0);
			expect($input.getAttribute('aria-activedescendant')).toBe('Combobox-result-0');
			expect($listboxOptionSelected($input)).toBe(true);
		});
	});

	it('opens on Alt+ArrowDown without selecting an option', async () => {
		const { $input, combobox } = createCombobox();

		press($input, 'ArrowDown', { altKey: true });

		await vi.waitFor(() => {
			expect(combobox.expanded).toBe(true);
			expect(combobox.selectedIndex).toBe(-1);
			expect($input.getAttribute('aria-activedescendant')).toBe('');
		});
	});

	it('opens on ArrowUp and moves visual focus to the last option', async () => {
		const { $input, combobox } = createCombobox();

		press($input, 'ArrowUp');

		await vi.waitFor(() => {
			expect(combobox.expanded).toBe(true);
			expect(combobox.selectedIndex).toBe(monsters.length - 1);
			expect($input.getAttribute('aria-activedescendant')).toBe('Combobox-result-2');
		});
	});

	it('wraps ArrowDown / ArrowUp within the listbox', async () => {
		const { $input, combobox } = createCombobox();

		press($input, 'ArrowDown');
		await vi.waitFor(() => expect(combobox.selectedIndex).toBe(0));

		press($input, 'ArrowDown');
		await vi.waitFor(() => expect(combobox.selectedIndex).toBe(1));

		press($input, 'ArrowUp');
		await vi.waitFor(() => expect(combobox.selectedIndex).toBe(0));

		press($input, 'ArrowUp');
		await vi.waitFor(() => expect(combobox.selectedIndex).toBe(monsters.length - 1));
	});

	it('selects the focused option with Enter and closes the listbox', async () => {
		const { $input, combobox } = createCombobox();

		press($input, 'ArrowDown');
		await vi.waitFor(() => expect(combobox.selectedIndex).toBe(0));

		press($input, 'Enter');

		expect($input.value).toBe('Beholder');
		expect(combobox.expanded).toBe(false);
		expect($input.getAttribute('aria-expanded')).toBe('false');
	});

	it('closes with Escape without clearing the textbox when open', async () => {
		const { $input, combobox } = createCombobox();

		$input.value = 'B';
		$input.dispatchEvent(new Event('input', { bubbles: true }));

		await vi.waitFor(() => expect(combobox.expanded).toBe(true));

		press($input, 'Escape');

		expect(combobox.expanded).toBe(false);
		expect($input.value).toBe('B');
	});

	it('clears the textbox with Escape when the listbox is closed', () => {
		const { $input } = createCombobox();

		$input.value = 'B';
		press($input, 'Escape');

		expect($input.value).toBe('');
	});

	it('clears visual focus on ArrowLeft / Home while keeping the list open', async () => {
		const { $input, combobox } = createCombobox();

		press($input, 'ArrowDown');
		await vi.waitFor(() => expect(combobox.selectedIndex).toBe(0));

		press($input, 'ArrowLeft');

		expect(combobox.selectedIndex).toBe(-1);
		expect($input.getAttribute('aria-activedescendant')).toBe('');
		expect(combobox.expanded).toBe(true);
	});

	it('keeps the typed value when leaving without choosing an option', async () => {
		const { $input, combobox } = createCombobox();

		$input.value = 'Xyz';
		$input.dispatchEvent(new Event('input', { bubbles: true }));

		await vi.waitFor(() => expect(combobox.expanded).toBe(false));

		$input.value = 'B';
		$input.dispatchEvent(new Event('input', { bubbles: true }));
		await vi.waitFor(() => expect(combobox.expanded).toBe(true));

		document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));

		await vi.waitFor(() => {
			expect($input.value).toBe('B');
			expect(combobox.expanded).toBe(false);
		});
	});
});

const $listboxOptionSelected = ($input: HTMLInputElement) => {
	const id = $input.getAttribute('aria-activedescendant');

	if (!id) {
		return false;
	}

	const option = document.getElementById(id);

	return 'true' === option?.getAttribute('aria-selected');
};
