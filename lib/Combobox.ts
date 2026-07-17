import Props from './Props';
import Keyboard from './keyboard';
import {
	EVENTS,
	type EmptyDetail,
	type EventName,
	type HideOptions,
	type Mode,
	type OnSelect,
	type Option,
	type Options,
	type Render,
	type RunOptions,
	type SearchFn,
	type SearchResult,
	type SelectDetail,
	type SelectMode,
	type Write,
} from './types';

const ACTIVE_CLASS = 'is-active';
const LOADING_CLASS = 'is-loading';

export default class Combobox {
	input: HTMLInputElement;
	listbox: HTMLElement;
	button: HTMLButtonElement | null = null;

	index = -1;
	options: Option[] = [];
	value = '';
	loading = false;
	expanded = false;

	mode: Mode;
	selectMode: SelectMode;
	search: SearchFn;
	autoselect: boolean;
	autocomplete: string;
	debounce: number;
	minLength: number;
	openOnEmpty: boolean;
	render: Render;
	write: Write;
	onSelect: OnSelect | null;

	private searchId = 0;
	private debounceTimer: ReturnType<typeof setTimeout> | null = null;
	private abortController: AbortController | null = null;
	private readonly keyboard: Keyboard;

	constructor(input: HTMLInputElement, listbox: HTMLElement, options: Options) {
		const {
			search,
			mode = 'managed',
			selectMode = 'value',
			onSelect = null,
			debounce = 0,
			minLength = 0,
			openOnEmpty = false,
			autoselect = false,
			write = (el, value) => {
				el.value = value;
			},
			render = (result, props) => `<li${props}>${result}</li>`,
			button = null,
		} = options;

		this.input = input;
		this.listbox = listbox;
		this.button = button;

		this.mode = mode;
		this.selectMode = selectMode;
		this.onSelect = onSelect;
		this.debounce = Math.max(0, debounce);
		this.minLength = Math.max(0, minLength);
		this.openOnEmpty = openOnEmpty;
		this.search = search;
		this.autoselect = autoselect;
		this.autocomplete = this.input.getAttribute('aria-autocomplete') || 'list';
		this.render = render;
		this.write = write;

		this.keyboard = new Keyboard(this);
		this.sync(-1);
	}

	/** Whether an option has visual focus (`aria-activedescendant`). */
	get focused(): boolean {
		return -1 < this.index;
	}

	init(): void {
		this.button = this.resolveButton(this.button);
		this.hide({ force: true, clear: false });
		this.bind();
	}

	destroy(): void {
		this.searchId += 1;
		this.clearDebounce();
		this.abort();

		this.input.removeEventListener('input', this.onInput);
		this.input.removeEventListener('keydown', this.keyboard.handle);
		this.input.removeEventListener('click', this.onInputClick);
		this.input.removeEventListener('focus', this.onFocus);
		this.input.removeEventListener('blur', this.onBlur);
		this.listbox.removeEventListener('mousedown', this.onListboxMousedown);
		this.listbox.removeEventListener('click', this.onListboxClick);
		this.button?.removeEventListener('mousedown', this.onButtonMousedown);
		this.button?.removeEventListener('click', this.onButtonClick);
		document.removeEventListener('click', this.onDocumentClick);
	}

	show(): void {
		this.listbox.classList.add(ACTIVE_CLASS);
		this.listbox.removeAttribute('hidden');
		this.expand();
	}

	hide({ force = false, clear = true }: HideOptions = {}): void {
		if (!force && !this.expanded) {
			return;
		}

		const selected = this.options[this.index];

		if (this.autoselect && selected && 'value' === this.selectMode) {
			const { value } = selected;

			this.write(this.input, value);
			this.value = value;
		}

		this.index = -1;

		if (clear) {
			this.clear();
		} else {
			this.options.forEach(({ element }) => {
				element.setAttribute('aria-selected', 'false');
			});
		}

		this.clearActiveDescendant();
		this.listbox.classList.remove(ACTIVE_CLASS);
		this.listbox.setAttribute('hidden', '');
		this.input.setAttribute('aria-expanded', 'false');
		this.button?.setAttribute('aria-expanded', 'false');
		this.expanded = false;
	}

	/** Accept the visually focused option (Enter / click / Tab). */
	select = (): void => {
		const option = this.options[this.index] ?? null;
		const detail = this.detail(option, this.index);

		if (option && 'value' === this.selectMode) {
			const { value } = option;

			this.write(this.input, value);
			this.value = value;
		}

		this.onSelect?.(detail);
		this.emit(EVENTS.submit, detail);
		this.hide({ force: true });
	};

	/**
	 * Find the optional open button linked through `aria-controls`
	 * (space-separated id list supported).
	 */
	private resolveButton(explicit: HTMLButtonElement | null): HTMLButtonElement | null {
		if (explicit instanceof HTMLButtonElement) {
			return explicit;
		}

		const { id } = this.listbox;

		if (!id) {
			return null;
		}

		const buttons = document.querySelectorAll<HTMLButtonElement>('button[aria-controls]');

		for (const button of buttons) {
			const controls = button.getAttribute('aria-controls');

			if (!controls) {
				continue;
			}

			const ids = controls.trim().split(/\s+/);

			if (ids.includes(id)) {
				return button;
			}
		}

		return null;
	}

	private bind(): void {
		this.input.addEventListener('input', this.onInput);
		this.input.addEventListener('keydown', this.keyboard.handle);
		this.input.addEventListener('click', this.onInputClick);
		this.input.addEventListener('focus', this.onFocus);
		this.input.addEventListener('blur', this.onBlur);

		this.listbox.addEventListener('mousedown', this.onListboxMousedown);
		this.listbox.addEventListener('click', this.onListboxClick);

		if (this.button) {
			this.button.addEventListener('mousedown', this.onButtonMousedown);
			this.button.addEventListener('click', this.onButtonClick);
		}

		document.addEventListener('click', this.onDocumentClick);
	}

	private isTarget(target: EventTarget | null): boolean {
		if (!(target instanceof Node)) {
			return false;
		}

		return (
			this.input === target ||
			this.input.contains(target) ||
			this.listbox === target ||
			this.listbox.contains(target) ||
			this.button === target ||
			!!this.button?.contains(target)
		);
	}

	private onDocumentClick = ({ target }: MouseEvent): void => {
		if (this.isTarget(target)) {
			return;
		}

		this.hide({ force: true });
	};

	private onListboxMousedown = (event: MouseEvent): void => {
		// Keep focus on the textbox (aria-activedescendant pattern).
		event.preventDefault();
	};

	private onInput = ({ target }: Event): void => {
		if (!(target instanceof HTMLInputElement)) {
			return;
		}

		const { value } = target;

		this.value = value;
		this.blurOption();
		this.schedule(value);
	};

	private onInputClick = (event: MouseEvent): void => {
		event.stopPropagation();
		void this.toggle();
	};

	private onButtonMousedown = (event: MouseEvent): void => {
		event.preventDefault();
	};

	private onButtonClick = (event: MouseEvent): void => {
		event.preventDefault();
		event.stopPropagation();
		void this.toggle().then(() => {
			this.input.focus();
		});
	};

	private onListboxClick = ({ target }: MouseEvent): void => {
		if (!(target instanceof Element)) {
			return;
		}

		const option = target.closest<HTMLElement>('[role="option"]');

		if (!option || !this.listbox.contains(option)) {
			return;
		}

		let index = this.options.findIndex(({ element }) => element === option);

		if (0 > index) {
			this.sync(-1);
			index = this.options.findIndex(({ element }) => element === option);

			if (0 > index) {
				return;
			}
		}

		this.index = index;
		this.select();
	};

	private onFocus = ({ target }: FocusEvent): void => {
		if (!(target instanceof HTMLInputElement)) {
			return;
		}

		const { value } = target;

		this.value = value;
		this.blurOption();
	};

	private onBlur = ({ relatedTarget }: FocusEvent): void => {
		if (this.isTarget(relatedTarget)) {
			return;
		}
	};

	private async toggle(): Promise<void> {
		if (this.expanded) {
			this.hide({ force: true });
			return;
		}

		const opened = await this.ensureOpen();

		if (opened) {
			this.blurOption();
		}
	}

	/** Clear visual focus without closing the listbox. */
	blurOption(): void {
		if (!this.focused) {
			this.clearActiveDescendant();
			return;
		}

		this.index = -1;
		this.refresh(this.index);
	}

	/** Sync ARIA on existing options, then announce active descendant. */
	refresh(index: number): void {
		this.sync(index);
		this.active(index);

		const { options, value } = this;

		this.emit(EVENTS.update, { options, index, value });
	}

	/** Build managed option markup from string labels. */
	private build(index: number, labels: string[]): void {
		this.listbox.innerHTML = '';

		const { length } = labels;
		const { id } = this.listbox;

		labels.forEach((label, i) => {
			const props = new Props(i, index, id, length);

			this.listbox.insertAdjacentHTML('beforeend', this.render(label, props));
		});

		this.sync(index);
	}

	/**
	 * Reflect selection on existing `[role="option"]` nodes.
	 * Does not invent markup — options must already have stable `id`s.
	 */
	private sync(index: number): void {
		const elements = [...this.listbox.querySelectorAll<HTMLElement>('[role="option"]')];

		this.options = elements.map((element, i) => {
			element.setAttribute('aria-selected', i === index ? 'true' : 'false');

			const { id, textContent, dataset } = element;
			const label = (textContent ?? '').trim();

			return {
				id,
				label,
				value: dataset.value ?? label,
				element,
			};
		});
	}

	private active(index: number): void {
		if (-1 < index && this.options[index]) {
			const { id, element } = this.options[index];

			// Never point activedescendant at a missing / empty id (invalid IDREF).
			if (id) {
				this.input.setAttribute('aria-activedescendant', id);
				element.scrollIntoView({ block: 'nearest' });
				return;
			}
		}

		this.clearActiveDescendant();
	}

	/** Remove `aria-activedescendant` — empty string is an invalid IDREF. */
	private clearActiveDescendant(): void {
		this.input.removeAttribute('aria-activedescendant');
	}

	private emit(name: EventName, detail?: unknown): void {
		this.input.dispatchEvent(
			new CustomEvent(name, {
				detail,
				bubbles: true,
			}),
		);
	}

	private setLoading(on: boolean): void {
		this.loading = on;
		this.input.classList.toggle(LOADING_CLASS, on);
		this.listbox.classList.toggle(LOADING_CLASS, on);

		if (on) {
			this.listbox.setAttribute('aria-busy', 'true');
			return;
		}

		this.listbox.removeAttribute('aria-busy');
	}

	private detail(option: Option | null, index: number): SelectDetail {
		const { value = '' } = option ?? {};

		return { option, index, value };
	}

	/** Open the listbox if needed (runs search when closed / empty). */
	async ensureOpen(): Promise<boolean> {
		if (this.expanded && 0 < this.options.length) {
			return true;
		}

		const { value } = this.input;

		await this.run(value, { openWhenEmpty: true });

		return this.expanded && 0 < this.options.length;
	}

	private schedule(value: string): void {
		this.clearDebounce();

		if (value.trim().length < this.minLength) {
			this.abort();
			this.searchId += 1;
			this.clear();
			this.emit(EVENTS.empty, { value } satisfies EmptyDetail);
			this.hide({ force: true });
			return;
		}

		if (0 < this.debounce) {
			this.debounceTimer = setTimeout(() => {
				this.debounceTimer = null;
				void this.run(value);
			}, this.debounce);
			return;
		}

		void this.run(value);
	}

	private async run(
		value: string,
		{ openWhenEmpty = false }: RunOptions = {},
	): Promise<void> {
		this.abort();
		this.abortController = new AbortController();

		const requestId = ++this.searchId;
		const { signal } = this.abortController;

		this.emit(EVENTS.loading);
		this.setLoading(true);

		let raw: SearchResult;

		try {
			raw = await this.search(value, { signal });
		} catch (error) {
			if (signal.aborted || requestId !== this.searchId) {
				return;
			}

			this.setLoading(false);
			throw error;
		}

		if (requestId !== this.searchId) {
			return;
		}

		this.apply(raw);
		this.emit(EVENTS.loaded);
		this.setLoading(false);

		if (0 === this.options.length) {
			this.emit(EVENTS.empty, { value } satisfies EmptyDetail);

			if (this.openOnEmpty) {
				this.show();
				return;
			}

			this.hide({ force: true });
			return;
		}

		if (!openWhenEmpty && 0 === value.length && 'list' === this.autocomplete) {
			this.index = -1;
			this.refresh(this.index);
			this.hide({ force: true, clear: false });
			return;
		}

		this.index = this.autoselect ? 0 : -1;
		this.refresh(this.index);
		this.show();
	}

	private apply(raw: SearchResult): void {
		if (Array.isArray(raw)) {
			if (0 === raw.length) {
				this.clear({ clearDom: 'managed' === this.mode });
				return;
			}

			if ('string' === typeof raw[0]) {
				this.build(-1, raw as string[]);
				return;
			}

			this.replace(raw as HTMLElement[]);
			return;
		}

		const { html, options } = raw;

		if (html != null && 'external' === this.mode) {
			this.listbox.innerHTML = html;
			this.sync(-1);
			return;
		}

		if (options) {
			if (0 === options.length) {
				this.clear({ clearDom: true });
				return;
			}

			if ('string' === typeof options[0]) {
				this.build(-1, options as string[]);
				return;
			}

			this.replace(options as HTMLElement[]);
			return;
		}

		if ('external' === this.mode) {
			this.sync(-1);
			return;
		}

		this.clear({ clearDom: true });
	}

	private replace(elements: HTMLElement[]): void {
		this.listbox.innerHTML = '';
		elements.forEach(element => {
			this.listbox.appendChild(element);
		});
		this.sync(-1);
	}

	private clear({ clearDom = true }: { clearDom?: boolean } = {}): void {
		this.options = [];
		this.index = -1;

		if (clearDom) {
			this.listbox.innerHTML = '';
		}
	}

	private expand(): void {
		this.input.setAttribute('aria-expanded', 'true');
		this.button?.setAttribute('aria-expanded', 'true');
		this.expanded = true;
	}

	private clearDebounce(): void {
		if (this.debounceTimer) {
			clearTimeout(this.debounceTimer);
			this.debounceTimer = null;
		}
	}

	private abort(): void {
		this.abortController?.abort();
		this.abortController = null;
	}
}
