import { afterEach, describe, expect, it, vi } from 'vitest';
import Combobox from './Combobox';
import { EVENTS } from './types';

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
	const input = document.createElement('input');
	input.setAttribute('role', 'combobox');
	input.setAttribute('aria-autocomplete', autocomplete);
	input.setAttribute('aria-expanded', 'false');
	input.setAttribute('aria-controls', 'listbox');

	const listbox = document.createElement('ul');
	listbox.id = 'listbox';
	listbox.setAttribute('role', 'listbox');
	listbox.setAttribute('aria-label', 'Monsters');

	monsters.forEach((label, index) => {
		const option = document.createElement('li');
		option.setAttribute('role', 'option');
		option.id = `seed-${index}`;
		option.textContent = label;
		listbox.appendChild(option);
	});

	let button: HTMLButtonElement | null = null;

	if (withButton) {
		button = document.createElement('button');
		button.type = 'button';
		button.tabIndex = -1;
		button.setAttribute('aria-label', 'Monsters');
		button.setAttribute('aria-controls', 'listbox');
		button.setAttribute('aria-expanded', 'false');
		document.body.append(button);
	}

	document.body.append(input, listbox);

	const combobox = new Combobox(input, listbox, {
		button,
		search:
			search ??
			(value =>
				value.length < 1
					? monsters
					: monsters.filter(name => name.toLowerCase().startsWith(value.toLowerCase()))),
	});

	combobox.init();

	return { input, listbox, button, combobox };
};

const press = (input: HTMLInputElement, key: string, init: KeyboardEventInit = {}) => {
	input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));
};

describe('Combobox (APG list autocomplete)', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('binds keyboard handlers for aria-autocomplete="list"', () => {
		const { input, combobox } = createCombobox();

		expect(input.getAttribute('aria-expanded')).toBe('false');
		expect(combobox.expanded).toBe(false);
	});

	it('opens on textbox click and closes on a second click', async () => {
		const { input, combobox } = createCombobox();

		input.dispatchEvent(new MouseEvent('click', { bubbles: true }));

		await vi.waitFor(() => {
			expect(combobox.expanded).toBe(true);
			expect(combobox.index).toBe(-1);
		});

		input.dispatchEvent(new MouseEvent('click', { bubbles: true }));

		await vi.waitFor(() => {
			expect(combobox.expanded).toBe(false);
		});
	});

	it('toggles via the optional button and syncs aria-expanded', async () => {
		const { input, listbox, button, combobox } = createCombobox({ withButton: true });

		input.focus();
		button!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
		button!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

		await vi.waitFor(() => {
			expect(combobox.expanded).toBe(true);
			expect(button!.getAttribute('aria-expanded')).toBe('true');
			expect(input.getAttribute('aria-expanded')).toBe('true');
			expect(listbox.classList.contains('is-active')).toBe(true);
			expect(listbox.hasAttribute('hidden')).toBe(false);
		});

		button!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
		button!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

		await vi.waitFor(() => {
			expect(combobox.expanded).toBe(false);
			expect(button!.getAttribute('aria-expanded')).toBe('false');
		});
	});

	it('auto-discovers a button via aria-controls when button is omitted', async () => {
		const input = document.createElement('input');
		input.setAttribute('role', 'combobox');
		input.setAttribute('aria-autocomplete', 'list');

		const listbox = document.createElement('ul');
		listbox.id = 'listbox-auto';
		listbox.setAttribute('role', 'listbox');

		const button = document.createElement('button');
		button.type = 'button';
		button.setAttribute('aria-controls', 'listbox-auto');
		button.setAttribute('aria-expanded', 'false');

		document.body.append(input, button, listbox);

		const combobox = new Combobox(input, listbox, {
			search: () => monsters,
		});
		combobox.init();

		expect(combobox.button).toBe(button);

		button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

		await vi.waitFor(() => expect(combobox.expanded).toBe(true));
	});

	it('resolves a button when aria-controls lists several ids', () => {
		const input = document.createElement('input');
		input.setAttribute('role', 'combobox');
		input.setAttribute('aria-autocomplete', 'list');

		const listbox = document.createElement('ul');
		listbox.id = 'listbox-multi';
		listbox.setAttribute('role', 'listbox');

		const button = document.createElement('button');
		button.type = 'button';
		button.setAttribute('aria-controls', 'other-region listbox-multi status-live');
		button.setAttribute('aria-expanded', 'false');

		document.body.append(input, button, listbox);

		const combobox = new Combobox(input, listbox, {
			search: () => monsters,
		});
		combobox.init();

		expect(combobox.button).toBe(button);
	});

	it('dispatches CustomEvents on the input', async () => {
		const { input, combobox } = createCombobox();
		const updates: unknown[] = [];
		const submits: unknown[] = [];

		input.addEventListener(EVENTS.update, event => {
			updates.push((event as CustomEvent).detail);
		});
		input.addEventListener(EVENTS.submit, event => {
			submits.push((event as CustomEvent).detail);
		});

		press(input, 'ArrowDown');
		await vi.waitFor(() => expect(combobox.index).toBe(0));

		press(input, 'Enter');

		expect(submits).toHaveLength(1);
		expect(submits[0]).toMatchObject({
			value: 'Beholder',
			index: 0,
		});
		expect(updates.length).toBeGreaterThan(0);
	});

	it('filters results on input and opens the listbox', async () => {
		const { input, listbox, combobox } = createCombobox();

		input.value = 'B';
		input.dispatchEvent(new Event('input', { bubbles: true }));

		await vi.waitFor(() => {
			expect(combobox.options.map(option => option.value)).toEqual([
				'Beholder',
				'Bugbear',
			]);
			expect(input.getAttribute('aria-expanded')).toBe('true');
			expect(listbox.classList.contains('is-active')).toBe(true);
			expect(input.getAttribute('aria-activedescendant')).toBeNull();
		});
	});

	it('ignores stale async search results', async () => {
		let resolveSlow: ((value: string[]) => void) | undefined;
		let call = 0;

		const { input, combobox } = createCombobox({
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

		input.value = 'B';
		input.dispatchEvent(new Event('input', { bubbles: true }));

		input.value = 'M';
		input.dispatchEvent(new Event('input', { bubbles: true }));

		await vi.waitFor(() =>
			expect(combobox.options.map(option => option.value)).toEqual(['Mind Flayer']),
		);

		resolveSlow?.(['Beholder', 'Bugbear']);
		await Promise.resolve();

		expect(combobox.options.map(option => option.value)).toEqual(['Mind Flayer']);
	});

	it('opens on ArrowDown and moves visual focus to the first option', async () => {
		const { input, combobox } = createCombobox();

		press(input, 'ArrowDown');

		await vi.waitFor(() => {
			expect(combobox.expanded).toBe(true);
			expect(combobox.index).toBe(0);
			expect(input.getAttribute('aria-activedescendant')).toBe('listbox-option-0');
			expect(optionSelected(input)).toBe(true);
		});
	});

	it('opens on Alt+ArrowDown without selecting an option', async () => {
		const { input, combobox } = createCombobox();

		press(input, 'ArrowDown', { altKey: true });

		await vi.waitFor(() => {
			expect(combobox.expanded).toBe(true);
			expect(combobox.index).toBe(-1);
			expect(input.getAttribute('aria-activedescendant')).toBeNull();
		});
	});

	it('opens on ArrowUp and moves visual focus to the last option', async () => {
		const { input, combobox } = createCombobox();

		press(input, 'ArrowUp');

		await vi.waitFor(() => {
			expect(combobox.expanded).toBe(true);
			expect(combobox.index).toBe(monsters.length - 1);
			expect(input.getAttribute('aria-activedescendant')).toBe('listbox-option-2');
		});
	});

	it('wraps ArrowDown / ArrowUp within the listbox', async () => {
		const { input, combobox } = createCombobox();

		press(input, 'ArrowDown');
		await vi.waitFor(() => expect(combobox.index).toBe(0));

		press(input, 'ArrowDown');
		await vi.waitFor(() => expect(combobox.index).toBe(1));

		press(input, 'ArrowUp');
		await vi.waitFor(() => expect(combobox.index).toBe(0));

		press(input, 'ArrowUp');
		await vi.waitFor(() => expect(combobox.index).toBe(monsters.length - 1));
	});

	it('selects the focused option with Enter and closes the listbox', async () => {
		const { input, combobox } = createCombobox();

		press(input, 'ArrowDown');
		await vi.waitFor(() => expect(combobox.index).toBe(0));

		press(input, 'Enter');

		expect(input.value).toBe('Beholder');
		expect(combobox.expanded).toBe(false);
		expect(input.getAttribute('aria-expanded')).toBe('false');
	});

	it('closes with Escape without clearing the textbox when open', async () => {
		const { input, combobox } = createCombobox();

		input.value = 'B';
		input.dispatchEvent(new Event('input', { bubbles: true }));

		await vi.waitFor(() => expect(combobox.expanded).toBe(true));

		press(input, 'Escape');

		expect(combobox.expanded).toBe(false);
		expect(input.value).toBe('B');
	});

	it('clears the textbox with Escape when the listbox is closed', () => {
		const { input } = createCombobox();

		input.value = 'B';
		press(input, 'Escape');

		expect(input.value).toBe('');
	});

	it('clears visual focus on ArrowLeft / Home while keeping the list open', async () => {
		const { input, combobox } = createCombobox();

		press(input, 'ArrowDown');
		await vi.waitFor(() => expect(combobox.index).toBe(0));

		press(input, 'ArrowLeft');

		expect(combobox.index).toBe(-1);
		expect(input.getAttribute('aria-activedescendant')).toBeNull();
		expect(combobox.expanded).toBe(true);
	});

	it('keeps the typed value when leaving without choosing an option', async () => {
		const { input, combobox } = createCombobox();

		input.value = 'Xyz';
		input.dispatchEvent(new Event('input', { bubbles: true }));

		await vi.waitFor(() => expect(combobox.expanded).toBe(false));

		input.value = 'B';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		await vi.waitFor(() => expect(combobox.expanded).toBe(true));

		document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));

		await vi.waitFor(() => {
			expect(input.value).toBe('B');
			expect(combobox.expanded).toBe(false);
		});
	});
});

describe('Combobox extensions (search / external / select)', () => {
	afterEach(() => {
		document.body.innerHTML = '';
		vi.useRealTimers();
	});

	it('debounces input-driven searches', async () => {
		vi.useFakeTimers();

		const input = document.createElement('input');
		input.setAttribute('role', 'combobox');
		input.setAttribute('aria-autocomplete', 'list');
		const listbox = document.createElement('ul');
		listbox.id = 'listbox-debounce';
		listbox.setAttribute('role', 'listbox');
		document.body.append(input, listbox);

		const search = vi.fn(() => monsters);
		const combobox = new Combobox(input, listbox, {
			search,
			debounce: 200,
		});
		combobox.init();

		input.value = 'B';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.value = 'Be';
		input.dispatchEvent(new Event('input', { bubbles: true }));

		expect(search).not.toHaveBeenCalled();

		await vi.advanceTimersByTimeAsync(200);

		expect(search).toHaveBeenCalledTimes(1);
		expect(search.mock.calls[0]?.[0]).toBe('Be');
	});

	it('skips search below minLength and dispatches combobox:empty', async () => {
		const empties: unknown[] = [];
		const search = vi.fn(() => monsters);

		const input = document.createElement('input');
		input.setAttribute('role', 'combobox');
		input.setAttribute('aria-autocomplete', 'list');
		const listbox = document.createElement('ul');
		listbox.id = 'listbox-min';
		listbox.setAttribute('role', 'listbox');
		document.body.append(input, listbox);

		input.addEventListener(EVENTS.empty, event => {
			empties.push((event as CustomEvent).detail);
		});

		const combobox = new Combobox(input, listbox, {
			search,
			minLength: 2,
		});
		combobox.init();

		input.value = 'B';
		input.dispatchEvent(new Event('input', { bubbles: true }));

		await vi.waitFor(() => {
			expect(empties).toEqual([{ value: 'B' }]);
		});
		expect(search).not.toHaveBeenCalled();
		expect(combobox.expanded).toBe(false);

		input.value = 'Be';
		input.dispatchEvent(new Event('input', { bubbles: true }));

		await vi.waitFor(() => expect(search).toHaveBeenCalledTimes(1));
	});

	it('does not preventDefault on Enter when open without visual focus', async () => {
		const { input, combobox } = createCombobox();

		input.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		await vi.waitFor(() => expect(combobox.expanded).toBe(true));
		expect(combobox.index).toBe(-1);

		const event = new KeyboardEvent('keydown', {
			key: 'Enter',
			bubbles: true,
			cancelable: true,
		});
		input.dispatchEvent(event);

		expect(event.defaultPrevented).toBe(false);
		expect(combobox.expanded).toBe(false);
	});

	it('supports mode: external with html injection and grouped options', async () => {
		const input = document.createElement('input');
		input.setAttribute('role', 'combobox');
		input.setAttribute('aria-autocomplete', 'list');
		const listbox = document.createElement('div');
		listbox.id = 'listbox-external';
		listbox.setAttribute('role', 'listbox');
		document.body.append(input, listbox);

		const combobox = new Combobox(input, listbox, {
			mode: 'external',
			search: () => ({
				html: `
					<div role="group" aria-label="Brands">
						<p>Brands</p>
						<ul>
							<li role="option" id="ext-ace" data-value="Ace">Ace</li>
						</ul>
					</div>
					<ul>
						<li role="option" id="ext-pump" data-value="/products/pump">Pool Pump</li>
					</ul>
				`,
			}),
		});
		combobox.init();

		input.value = 'p';
		input.dispatchEvent(new Event('input', { bubbles: true }));

		await vi.waitFor(() => {
			expect(combobox.options).toHaveLength(2);
			expect(combobox.options.map(option => option.value)).toEqual([
				'Ace',
				'/products/pump',
			]);
			expect(listbox.querySelector('[role="group"]')).not.toBeNull();
		});

		press(input, 'ArrowDown');
		await vi.waitFor(() => expect(combobox.index).toBe(0));
		expect(input.getAttribute('aria-activedescendant')).toBe(combobox.options[0]?.id);
	});

	it('selectMode: custom does not fill the input and calls onSelect', async () => {
		const onSelect = vi.fn();
		const input = document.createElement('input');
		input.setAttribute('role', 'combobox');
		input.setAttribute('aria-autocomplete', 'list');
		const listbox = document.createElement('ul');
		listbox.id = 'listbox-custom';
		listbox.setAttribute('role', 'listbox');
		document.body.append(input, listbox);

		const combobox = new Combobox(input, listbox, {
			selectMode: 'custom',
			onSelect,
			search: () => monsters,
		});
		combobox.init();

		press(input, 'ArrowDown');
		await vi.waitFor(() => expect(combobox.index).toBe(0));

		input.value = 'typed';
		press(input, 'Enter');

		expect(input.value).toBe('typed');
		expect(onSelect).toHaveBeenCalledTimes(1);
		expect(onSelect.mock.calls[0]?.[0]).toMatchObject({
			value: 'Beholder',
			index: 0,
		});
		expect(combobox.expanded).toBe(false);
	});

	it('passes AbortSignal to search and aborts the previous request', async () => {
		const signals: AbortSignal[] = [];
		let resolveSlow: ((value: string[]) => void) | undefined;
		let call = 0;

		const input = document.createElement('input');
		input.setAttribute('role', 'combobox');
		input.setAttribute('aria-autocomplete', 'list');
		const listbox = document.createElement('ul');
		listbox.id = 'listbox-abort';
		listbox.setAttribute('role', 'listbox');
		document.body.append(input, listbox);

		const combobox = new Combobox(input, listbox, {
			search: (_value, context) => {
				call += 1;
				signals.push(context.signal);

				if (1 === call) {
					return new Promise(resolve => {
						resolveSlow = resolve;
					});
				}

				return Promise.resolve(['Mind Flayer']);
			},
		});
		combobox.init();

		input.value = 'B';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.value = 'M';
		input.dispatchEvent(new Event('input', { bubbles: true }));

		await vi.waitFor(() =>
			expect(combobox.options.map(option => option.value)).toEqual(['Mind Flayer']),
		);

		expect(signals[0]?.aborted).toBe(true);
		expect(signals[1]?.aborted).toBe(false);

		resolveSlow?.(monsters);
		await Promise.resolve();
		expect(combobox.options.map(option => option.value)).toEqual(['Mind Flayer']);
	});

	it('scopes managed option ids to the listbox id', async () => {
		const { input, listbox, combobox } = createCombobox();

		press(input, 'ArrowDown');
		await vi.waitFor(() => expect(combobox.index).toBe(0));

		expect(combobox.options[0]?.id).toBe('listbox-option-0');
		expect(listbox.querySelector('#listbox-option-0')).not.toBeNull();
	});

	it('sets aria-busy on the listbox while search is pending', async () => {
		let resolveSearch: ((value: string[]) => void) | undefined;

		const input = document.createElement('input');
		input.setAttribute('role', 'combobox');
		input.setAttribute('aria-autocomplete', 'list');
		const listbox = document.createElement('ul');
		listbox.id = 'listbox-busy';
		listbox.setAttribute('role', 'listbox');
		document.body.append(input, listbox);

		const combobox = new Combobox(input, listbox, {
			search: () =>
				new Promise(resolve => {
					resolveSearch = resolve;
				}),
		});
		combobox.init();

		input.value = 'B';
		input.dispatchEvent(new Event('input', { bubbles: true }));

		await vi.waitFor(() => expect(listbox.getAttribute('aria-busy')).toBe('true'));

		resolveSearch?.(monsters);
		await vi.waitFor(() => {
			expect(listbox.hasAttribute('aria-busy')).toBe(false);
			expect(combobox.options).toHaveLength(3);
		});
	});

	it('openOnEmpty keeps aria-expanded in sync with a visible listbox', async () => {
		const input = document.createElement('input');
		input.setAttribute('role', 'combobox');
		input.setAttribute('aria-autocomplete', 'list');
		const listbox = document.createElement('ul');
		listbox.id = 'listbox-empty';
		listbox.setAttribute('role', 'listbox');
		document.body.append(input, listbox);

		const combobox = new Combobox(input, listbox, {
			openOnEmpty: true,
			search: () => [],
		});
		combobox.init();

		input.value = 'zz';
		input.dispatchEvent(new Event('input', { bubbles: true }));

		await vi.waitFor(() => {
			expect(combobox.expanded).toBe(true);
			expect(input.getAttribute('aria-expanded')).toBe('true');
			expect(listbox.hasAttribute('hidden')).toBe(false);
			expect(listbox.classList.contains('is-active')).toBe(true);
			expect(input.hasAttribute('aria-activedescendant')).toBe(false);
		});
	});

	it('does not set aria-activedescendant when an option has no id', async () => {
		const input = document.createElement('input');
		input.setAttribute('role', 'combobox');
		input.setAttribute('aria-autocomplete', 'list');
		const listbox = document.createElement('div');
		listbox.id = 'listbox-noid';
		listbox.setAttribute('role', 'listbox');
		document.body.append(input, listbox);

		const combobox = new Combobox(input, listbox, {
			mode: 'external',
			search: () => ({
				html: `<li role="option">No id</li>`,
			}),
		});
		combobox.init();

		input.value = 'n';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		await vi.waitFor(() => expect(combobox.options).toHaveLength(1));

		press(input, 'ArrowDown');
		await vi.waitFor(() => expect(combobox.index).toBe(0));

		expect(input.hasAttribute('aria-activedescendant')).toBe(false);
	});
});

const optionSelected = (input: HTMLInputElement) => {
	const id = input.getAttribute('aria-activedescendant');

	if (!id) {
		return false;
	}

	const option = document.getElementById(id);

	return 'true' === option?.getAttribute('aria-selected');
};
