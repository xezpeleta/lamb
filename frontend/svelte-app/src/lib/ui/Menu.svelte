<script>
	/**
	 * A button that opens a short list of actions. Secondary and destructive actions of a
	 * page go here, not in the toolbar. Closes on Escape, on a click outside and after a choice.
	 * @type {{
	 *   label: string,
	 *   items: { id: string, label: string, danger?: boolean, separatorBefore?: boolean, disabled?: boolean }[],
	 *   onselect?: (id: string) => void,
	 *   align?: 'left' | 'right',
	 *   up?: boolean,
	 *   class?: string,
	 *   trigger?: import('svelte').Snippet
	 * }}
	 */
	let { label, items, onselect = undefined, align = 'right', up = false, class: className = '', trigger } = $props();
	import Icon from './Icon.svelte';

	let open = $state(false);
	/** @type {HTMLElement | undefined} */
	let root = $state();
	/** @type {HTMLElement | undefined} */
	let panel = $state();
	let position = $state('');

	// The list is placed against the window, not its parents, so a list or table that clips its
	// overflow never cuts it. It opens below the button, or above when there is no room below.
	function place() {
		const button = root?.querySelector('[aria-haspopup]');
		if (!button || !panel) return;
		const at = button.getBoundingClientRect();
		const height = panel.offsetHeight;
		const width = panel.offsetWidth;
		const gap = 6;
		const below = window.innerHeight - at.bottom;
		const goUp = up ? at.top >= height + gap : below < height + gap && at.top > below;
		const top = goUp ? Math.max(8, at.top - height - gap) : at.bottom + gap;
		const wanted = align === 'right' ? at.right - width : at.left;
		const left = Math.min(Math.max(8, wanted), Math.max(8, window.innerWidth - width - 8));
		position = `top:${Math.round(top)}px;left:${Math.round(left)}px;`;
	}
	$effect(() => {
		if (!open || !panel) return;
		place();
		/** @param {Event} [event] */
		const close = (event) => { if (!(event?.target instanceof Node && panel?.contains(event.target))) open = false; };
		// Scrolling anything, or resizing, would leave the list detached from its button.
		window.addEventListener('scroll', close, true);
		window.addEventListener('resize', close);
		return () => {
			window.removeEventListener('scroll', close, true);
			window.removeEventListener('resize', close);
		};
	});

	/** @param {MouseEvent} event */
	function outside(event) {
		if (open && root && event.target instanceof Node && !root.contains(event.target)) open = false;
	}
	/** @param {KeyboardEvent} event */
	function keys(event) {
		if (open && event.key === 'Escape') {
			open = false;
			/** @type {HTMLElement | null | undefined} */ (root?.querySelector('[aria-haspopup]'))?.focus();
		}
	}
	/** @param {string} id */
	function choose(id) {
		open = false;
		onselect?.(id);
	}
</script>

<svelte:document onclick={outside} onkeydown={keys} />

<div bind:this={root} class="relative inline-block {open ? 'z-30' : 'z-[1]'} {className}">
	<button
		type="button"
		aria-haspopup="menu"
		aria-expanded={open}
		aria-label={trigger ? undefined : label}
		title={trigger ? undefined : label}
		onclick={() => { position = ''; open = !open; }}
		class="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line bg-surface text-sm font-semibold text-ink hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent {trigger ? 'px-3' : 'w-9'}"
	>
		{#if trigger}{@render trigger()}{:else}<Icon name="more" />{/if}
	</button>
	{#if open}
		<div
			role="menu"
			aria-label={label}
			bind:this={panel}
			style={position || 'top:0;left:0;visibility:hidden;'}
			class="fixed z-50 flex max-h-[80vh] min-w-44 flex-col overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-lg"
		>
			{#each items as item (item.id)}
				{#if item.separatorBefore}<div class="my-1 h-px bg-line" role="separator"></div>{/if}
				<button
					type="button"
					role="menuitem"
					disabled={item.disabled}
					onclick={() => choose(item.id)}
					class="cursor-pointer rounded-md px-2.5 py-2 text-left text-sm hover:bg-sunken disabled:cursor-default disabled:opacity-50 {item.danger ? 'text-danger' : 'text-ink'}"
				>
					{item.label}
				</button>
			{/each}
		</div>
	{/if}
</div>
