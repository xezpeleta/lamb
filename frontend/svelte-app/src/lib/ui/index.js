// The LAMB UI kit. Screens import from '$lib/ui' and build from these, with token colours only.
export { default as Icon } from './Icon.svelte';
export { default as Button } from './Button.svelte';
export { default as Badge } from './Badge.svelte';
export { default as Tabs } from './Tabs.svelte';
export { default as Field, inputClass } from './Field.svelte';
export { default as Menu } from './Menu.svelte';
export { default as Card } from './Card.svelte';
export { default as PageHeader } from './PageHeader.svelte';
export { default as Dialog } from './Dialog.svelte';
export { default as Alert } from './Alert.svelte';
export { default as Segmented } from './Segmented.svelte';
export { default as EmptyState } from './EmptyState.svelte';
export { default as CopyField } from './CopyField.svelte';
export { default as Spinner } from './Spinner.svelte';

/**
 * Classes for a data table (administration grids: users, organizations, logs). Teacher-facing
 * lists of things they made use rows in a Card instead (see AssistantsList).
 */
export const tableClass = {
	wrap: 'overflow-x-auto rounded-xl border border-line bg-surface',
	table: 'min-w-full text-left text-sm',
	th: 'px-4 py-2.5 text-xs font-semibold whitespace-nowrap text-muted',
	tr: 'border-t border-line hover:bg-canvas',
	td: 'px-4 py-2.5 align-middle text-ink'
};
