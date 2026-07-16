export default class Props {
	id: string;
	class: string;
	'aria-posinset': number;
	'aria-setsize': number;
	role: string;
	'aria-selected'?: string;

	constructor(index: number, selectedIndex: number, baseClass: string, size: number) {
		this.id = `${baseClass}-result-${index}`;
		this.class = `list-group-item list-group-item-action ${baseClass}-result`;
		this['aria-posinset'] = index + 1;
		this['aria-setsize'] = size;
		this.role = 'option';

		if (index === selectedIndex) {
			this['aria-selected'] = 'true';
		}
	}

	toString(): string {
		const self = this as unknown as Record<string, string | number>;

		return Object.keys(this).reduce((str, key) => `${str} ${key}="${self[key]}"`, '');
	}
}
