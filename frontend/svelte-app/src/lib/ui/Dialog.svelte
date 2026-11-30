<script>
	/**
	 * A modal dialog: title, body, and a footer of buttons (primary last). Escape and a click
	 * on the backdrop close it unless `busy`. Every modal in the app is built on this.
	 * @type {{
	 *   open: boolean,
	 *   title: string,
	 *   onclose?: () => void,
	 *   size?: 'sm' | 'md' | 'lg' | 'xl',
	 *   busy?: boolean,
	 *   role?: 'dialog' | 'alertdialog' | 'alert',
	 *   id?: string,
	 *   class?: string,
	 *   children?: import('svelte').Snippet,
	 *   footer?: import('svelte').Snippet
	 * }}
	 */
	let { open, title, onclose = () => {}, size = 'md', busy = false, role = 'dialog', id = 'dialog', class: className = '', children, footer } = $props();
	import Icon from './Icon.svelte';

	const sizes = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-2xl', xl: 'max-w-4xl' };
	function close() {
		if (!busy) onclose();
	}
	/** @param {KeyboardEvent} event */
	function keys(event) {
		if (open && event.key === 'Escape') close();
	}
</script>

<svelte:window onkeydown={keys} />

{#if open}
	<div class="fixed inset-0 z-40 bg-ink/40" onclick={close} aria-hidden="true"></div>
	<div class="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4">
		<div
			{role}
			aria-modal={role === 'alert' ? undefined : 'true'}
			aria-labelledby="{id}-title"
			class="pointer-events-auto flex max-h-full w-full flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-xl {sizes[size]} {className}"
		>
			<div class="flex items-start justify-between gap-3 px-5 pt-4">
				<h3 id="{id}-title" class="text-base leading-6 font-bold text-ink">{title}</h3>
				<button type="button" onclick={close} disabled={busy} aria-label="Close" class="-mt-1 -mr-2 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-sunken hover:text-ink focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50">
					<Icon name="close" size={16} />
				</button>
			</div>
			<div class="min-h-0 flex-1 overflow-y-auto px-5 py-4 text-sm text-ink">{@render children?.()}</div>
			{#if footer}
				<div class="flex flex-col-reverse gap-2 border-t border-line px-5 py-3 sm:flex-row sm:justify-end">{@render footer()}</div>
			{/if}
		</div>
	</div>
{/if}
