<script>
	/**
	 * One level of tabs for the views of a page. Never nest a second Tabs under it.
	 * Tabs carry a name only, never a count: the list under them says how many there are.
	 * @type {{
	 *   tabs: { id: string, label: string }[],
	 *   value: string,
	 *   onchange?: (id: string) => void,
	 *   label?: string,
	 *   class?: string
	 * }}
	 */
	let { tabs, value = $bindable(), onchange = undefined, label = undefined, class: className = '' } = $props();

	/** @param {string} id */
	function select(id) {
		if (id === value) return;
		value = id;
		onchange?.(id);
	}

	/** @param {KeyboardEvent} event */
	function keys(event) {
		const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
		if (!step) return;
		event.preventDefault();
		const index = tabs.findIndex((tab) => tab.id === value);
		const next = tabs[(index + step + tabs.length) % tabs.length];
		select(next.id);
		/** @type {HTMLElement | null} */ (
			/** @type {HTMLElement} */ (event.currentTarget).querySelector(`[data-tab="${next.id}"]`)
		)?.focus();
	}
</script>

<!-- svelte-ignore a11y_interactive_supports_focus (focus lives on the tabs; arrow keys move between them) -->
<div role="tablist" aria-label={label} class="flex gap-5 overflow-x-auto border-b border-line {className}" onkeydown={keys}>
	{#each tabs as tab (tab.id)}
		<button
			type="button"
			role="tab"
			data-tab={tab.id}
			aria-selected={tab.id === value}
			tabindex={tab.id === value ? 0 : -1}
			onclick={() => select(tab.id)}
			class="-mb-px cursor-pointer border-b-2 py-2 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-accent
			{tab.id === value ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'}"
		>
			{tab.label}
		</button>
	{/each}
</div>
