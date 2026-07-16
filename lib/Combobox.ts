import Props from './Props';

const BASE_CLASS = 'Combobox';
const ACTIVE_CLASS = 'is-active';
const LOADING_CLASS = 'is-loading';

export type SearchFn = (value: string) => string[] | Promise<string[]>;
export type SetValueFn = (input: HTMLInputElement, value: string) => void;
export type GetValueFn = (result: string, props: Props) => string;

export type ComboboxUpdateDetail = {
	results: string[];
	selectedIndex: number;
	value: string;
};

export type ComboboxSubmitDetail = {
	selectedResult: string | undefined;
};

export interface ComboboxOptions {
	search: SearchFn;
	autoselect?: boolean;
	setValue?: SetValueFn;
	getValue?: GetValueFn;
	/** Optional open button (APG). Markup stays in the consumer HTML. */
	button?: HTMLButtonElement | null;
	/** @deprecated Use `button`. */
	$button?: HTMLButtonElement | null;
}

/**
 * Editable combobox with list autocomplete, aligned with the W3C APG pattern:
 * https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-autocomplete-list/
 */
export default class Combobox {
	$input: HTMLInputElement;
	$listbox: HTMLElement;
	$button: HTMLButtonElement | null = null;

	selectedIndex = -1;
	results: string[] = [];
	value = '';
	loading = false;
	expanded = false;

	search: (value: string) => Promise<string[]>;
	autoselect: boolean;
	autocomplete: string;
	getValue: GetValueFn;
	setValue: SetValueFn;

	private searchId = 0;

	constructor($input: HTMLInputElement, $listbox: HTMLElement, options: ComboboxOptions) {
		const {
			search,
			autoselect = false,
			setValue = (input, value) => {
				input.value = value;
			},
			getValue = (result, props) => `<li ${props}>${result}</li>`,
			button = null,
			$button = null,
		} = options;

		this.$input = $input;
		this.$listbox = $listbox;
		this.$button = button ?? $button;

		this.results = [...this.$listbox.querySelectorAll('[role="option"]')].map(option =>
			(option.textContent ?? '').trim(),
		);

		this.search = (value: string) => Promise.resolve(search(value));
		this.autoselect = autoselect;
		this.autocomplete = this.$input.getAttribute('aria-autocomplete') || 'list';

		this.getValue = getValue;
		this.setValue = setValue;
	}

	get hasVisualFocus(): boolean {
		return -1 < this.selectedIndex;
	}

	init(): void {
		this.$button = this.resolveButton(this.$button);
		this.hideListbox({ force: true, clearResults: false });
		this.update();
		this.initEvents();
	}

	/** Find the optional open button linked through `aria-controls`. */
	private resolveButton(explicit: HTMLButtonElement | null): HTMLButtonElement | null {
		if (explicit instanceof HTMLButtonElement) {
			return explicit;
		}

		const listboxId = this.$listbox.id;

		if (!listboxId) {
			return null;
		}

		const escaped =
			typeof CSS !== 'undefined' && 'escape' in CSS ? CSS.escape(listboxId) : listboxId;

		return document.querySelector<HTMLButtonElement>(`button[aria-controls="${escaped}"]`);
	}

	initEvents(): void {
		this.$input.addEventListener('input', this.handleInput);
		this.$input.addEventListener('keydown', this.handleKeydown);
		this.$input.addEventListener('click', this.handleInputClick);
		this.$input.addEventListener('focus', this.handleFocus);
		this.$input.addEventListener('blur', this.handleBlur);

		this.$listbox.addEventListener('mousedown', this.handleMousedown);
		this.$listbox.addEventListener('click', this.handleClick);

		if (this.$button) {
			this.$button.addEventListener('mousedown', this.handleButtonMouseDown);
			this.$button.addEventListener('click', this.handleButtonClick);
		}

		document.addEventListener('click', this.handleDocumentClick);
	}

	destroy(): void {
		this.searchId += 1;

		this.$input.removeEventListener('input', this.handleInput);
		this.$input.removeEventListener('keydown', this.handleKeydown);
		this.$input.removeEventListener('click', this.handleInputClick);
		this.$input.removeEventListener('focus', this.handleFocus);
		this.$input.removeEventListener('blur', this.handleBlur);
		this.$listbox.removeEventListener('mousedown', this.handleMousedown);
		this.$listbox.removeEventListener('click', this.handleClick);
		this.$button?.removeEventListener('mousedown', this.handleButtonMouseDown);
		this.$button?.removeEventListener('click', this.handleButtonClick);
		document.removeEventListener('click', this.handleDocumentClick);
	}

	private isComboboxTarget(target: EventTarget | null): boolean {
		if (!(target instanceof Node)) {
			return false;
		}

		return (
			this.$input === target ||
			this.$input.contains(target) ||
			this.$listbox === target ||
			this.$listbox.contains(target) ||
			this.$button === target ||
			!!this.$button?.contains(target)
		);
	}

	handleDocumentClick = (event: MouseEvent): void => {
		if (this.isComboboxTarget(event.target)) {
			return;
		}

		this.hideListbox({ force: true });
	};

	handleMousedown = (event: MouseEvent): void => {
		// Keep focus on the textbox when clicking an option (aria-activedescendant pattern).
		event.preventDefault();
	};

	handleKeydown = (event: KeyboardEvent): void => {
		if (event.ctrlKey || event.shiftKey) {
			return;
		}

		switch (event.key) {
			case 'Enter':
				this.onEnter(event);
				break;
			case 'ArrowDown':
				void this.onArrowDown(event);
				break;
			case 'ArrowUp':
				void this.onArrowUp(event);
				break;
			case 'Escape':
				this.onEscape(event);
				break;
			case 'Tab':
				this.onTab();
				break;
			case 'Home':
				this.onHome(event);
				break;
			case 'End':
				this.onEnd(event);
				break;
			case 'ArrowLeft':
			case 'ArrowRight':
				this.clearVisualFocus();
				break;
			default:
				break;
		}
	};

	handleInput = ({ target }: Event): void => {
		if (!(target instanceof HTMLInputElement)) {
			return;
		}

		this.value = target.value;
		this.clearVisualFocus();
		void this.updateListbox(this.value);
	};

	handleInputClick = (event: MouseEvent): void => {
		event.stopPropagation();
		void this.toggleListbox();
	};

	handleButtonMouseDown = (event: MouseEvent): void => {
		// Keep focus on the textbox (do not blur before click toggles the listbox).
		event.preventDefault();
	};

	handleButtonClick = (event: MouseEvent): void => {
		event.preventDefault();
		event.stopPropagation();
		void this.toggleListbox().then(() => {
			this.$input.focus();
		});
	};

	handleClick = ({ target }: MouseEvent): void => {
		if (!(target instanceof Element)) {
			return;
		}

		const result = target.closest('[aria-posinset]');

		if (!result) {
			return;
		}

		this.selectedIndex = parseInt(result.getAttribute('aria-posinset') ?? '0', 10) - 1;
		const selectedResult = this.results[this.selectedIndex];

		this.select();
		this.dispatch('Combobox.submit', { selectedResult });
	};

	handleFocus = ({ target }: FocusEvent): void => {
		if (!(target instanceof HTMLInputElement)) {
			return;
		}

		this.value = target.value;
		this.clearVisualFocus();
	};

	handleBlur = (event: FocusEvent): void => {
		if (this.isComboboxTarget(event.relatedTarget)) {
			return;
		}

		// Outside click is handled by handleDocumentClick; blur alone must not fight the button.
	};

	async toggleListbox(): Promise<void> {
		if (this.expanded) {
			this.hideListbox({ force: true });
			return;
		}

		const opened = await this.ensureOpen();

		if (opened) {
			this.clearVisualFocus();
		}
	}

	onEnter(event: KeyboardEvent): void {
		if (!this.expanded && !this.hasVisualFocus) {
			return;
		}

		event.preventDefault();

		if (this.hasVisualFocus) {
			const selectedResult = this.results[this.selectedIndex];

			this.select();
			this.dispatch('Combobox.submit', { selectedResult });
			return;
		}

		this.hideListbox({ force: true });
	}

	async onArrowDown(event: KeyboardEvent): Promise<void> {
		event.preventDefault();

		const opened = await this.ensureOpen();

		if (!opened) {
			return;
		}

		// Alt + Down Arrow: open without moving focus or changing selection.
		if (event.altKey) {
			this.clearVisualFocus();
			return;
		}

		if (this.hasVisualFocus) {
			this.selectedIndex =
				this.selectedIndex + 1 > this.results.length - 1 ? 0 : this.selectedIndex + 1;
		} else {
			this.selectedIndex = 0;
		}

		this.handleUpdate(this.results, this.selectedIndex);
	}

	async onArrowUp(event: KeyboardEvent): Promise<void> {
		event.preventDefault();

		const opened = await this.ensureOpen();

		if (!opened) {
			return;
		}

		// Alt + Up Arrow: open without moving focus (APG optional pairing with Alt+Down).
		if (event.altKey) {
			this.clearVisualFocus();
			return;
		}

		if (this.hasVisualFocus) {
			this.selectedIndex =
				0 > this.selectedIndex - 1 ? this.results.length - 1 : this.selectedIndex - 1;
		} else {
			this.selectedIndex = this.results.length - 1;
		}

		this.handleUpdate(this.results, this.selectedIndex);
	}

	onEscape(event: KeyboardEvent): void {
		event.preventDefault();

		if (this.expanded) {
			this.hideListbox({ force: true });
			return;
		}

		this.setValue(this.$input, '');
		this.value = '';
	}

	onTab(): void {
		if (this.hasVisualFocus) {
			const selectedResult = this.results[this.selectedIndex];

			this.select();
			this.dispatch('Combobox.submit', { selectedResult });
			return;
		}

		this.hideListbox({ force: true });
	}

	onHome(event: KeyboardEvent): void {
		if (!this.hasVisualFocus) {
			return;
		}

		event.preventDefault();
		this.clearVisualFocus();
		this.$input.setSelectionRange(0, 0);
	}

	onEnd(event: KeyboardEvent): void {
		if (!this.hasVisualFocus) {
			return;
		}

		event.preventDefault();
		this.clearVisualFocus();

		const length = this.$input.value.length;
		this.$input.setSelectionRange(length, length);
	}

	clearVisualFocus(): void {
		if (!this.hasVisualFocus) {
			this.$input.setAttribute('aria-activedescendant', '');
			return;
		}

		this.selectedIndex = -1;
		this.handleUpdate(this.results, this.selectedIndex);
	}

	handleUpdate(results: string[], selectedIndex: number): void {
		this.$listbox.innerHTML = '';

		results.forEach((result, index) => {
			const props = new Props(index, selectedIndex, BASE_CLASS, results.length);
			const resultHTML = this.renderResult(result, props);

			this.$listbox.insertAdjacentHTML('beforeend', resultHTML);
		});

		this.$input.setAttribute(
			'aria-activedescendant',
			-1 < selectedIndex ? `${BASE_CLASS}-result-${selectedIndex}` : '',
		);

		if (-1 < selectedIndex) {
			const active = this.$listbox.querySelector(`#${BASE_CLASS}-result-${selectedIndex}`);

			active?.scrollIntoView({ block: 'nearest' });
		}

		this.dispatch('Combobox.update', { results, selectedIndex, value: this.value });
	}

	private dispatch<T>(
		name: 'Combobox.loading' | 'Combobox.loaded' | 'Combobox.update' | 'Combobox.submit',
		detail?: T,
	): void {
		this.$input.dispatchEvent(
			new CustomEvent(name, {
				detail,
				bubbles: true,
			}),
		);
	}

	handleLoading(): void {
		this.loading = true;
		this.$input.classList.add(LOADING_CLASS);
		this.$listbox.classList.add(LOADING_CLASS);
		this.update();
	}

	handleLoaded(): void {
		this.loading = false;
		this.$input.classList.remove(LOADING_CLASS);
		this.$listbox.classList.remove(LOADING_CLASS);
		this.update();
	}

	select = (): void => {
		const result = this.results[this.selectedIndex];

		if (result) {
			this.setValue(this.$input, result);
			this.value = result;
		}

		this.hideListbox({ force: true });
	};

	async ensureOpen(): Promise<boolean> {
		if (this.expanded && 0 < this.results.length) {
			return true;
		}

		await this.updateListbox(this.$input.value, { openWhenEmpty: true });

		return this.expanded && 0 < this.results.length;
	}

	async updateListbox(
		value: string,
		{ openWhenEmpty = false }: { openWhenEmpty?: boolean } = {},
	): Promise<void> {
		const requestId = ++this.searchId;

		this.dispatch('Combobox.loading');
		this.handleLoading();

		const results = await this.search(value);

		// Ignore stale responses when a newer search has started.
		if (requestId !== this.searchId) {
			return;
		}

		this.results = results;
		this.dispatch('Combobox.loaded');
		this.handleLoaded();

		if (0 === this.results.length) {
			this.hideListbox({ force: true });
			return;
		}

		if (!openWhenEmpty && 0 === value.length && 'list' === this.autocomplete) {
			// List autocomplete: do not open on empty input unless Arrow keys request it.
			this.selectedIndex = -1;
			this.handleUpdate(this.results, this.selectedIndex);
			this.hideListbox({ force: true, clearResults: false });
			return;
		}

		this.selectedIndex = this.autoselect ? 0 : -1;
		this.handleUpdate(this.results, this.selectedIndex);
		this.showListbox();
	}

	showListbox(): void {
		this.$listbox.classList.add(ACTIVE_CLASS);
		this.$listbox.removeAttribute('hidden');
		this.$input.setAttribute('aria-expanded', 'true');
		this.$button?.setAttribute('aria-expanded', 'true');
		this.expanded = true;
		this.update();
	}

	hideListbox({
		force = false,
		clearResults = true,
	}: {
		force?: boolean;
		clearResults?: boolean;
	} = {}): void {
		if (!force && !this.expanded) {
			return;
		}

		const selectedResult = this.results[this.selectedIndex];

		if (this.autoselect && selectedResult) {
			this.setValue(this.$input, selectedResult);
			this.value = selectedResult;
		}

		this.selectedIndex = -1;

		if (clearResults) {
			this.results = [];
			this.handleUpdate(this.results, this.selectedIndex);
		} else {
			this.$input.setAttribute('aria-activedescendant', '');
		}

		this.$listbox.classList.remove(ACTIVE_CLASS);
		this.$listbox.setAttribute('hidden', '');
		this.$input.setAttribute('aria-expanded', 'false');
		this.$input.setAttribute('aria-activedescendant', '');
		this.$button?.setAttribute('aria-expanded', 'false');
		this.expanded = false;
		this.update();
	}

	renderResult(result: string, props: Props): string {
		return this.getValue(result, props);
	}

	show(): void {
		this.showListbox();
	}

	hide(): void {
		this.hideListbox({ force: true });
	}

	update(): void {
		// Hook for subclasses / consumers.
	}
}
