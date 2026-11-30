<script>
	/**
	 * A small switch between two or three views of the same thing, inside a tab. Not for
	 * page navigation: that is Tabs.
	 * @type {{ options: { id: string, label: string }[], value: string, onchange?: (id: string) => void, label?: string, class?: string }}
	 */
	let { options, value = $bindable(), onchange = undefined, label = undefined, class: className = '' } = $props();
</script>

<div role="group" aria-label={label} class="inline-flex rounded-lg bg-sunken p-0.5 {className}">
	{#each options as option (option.id)}
		<button
			type="button"
			aria-pressed={option.id === value}
			onclick={() => { if (option.id !== value) { value = option.id; onchange?.(option.id); } }}
			class="cursor-pointer rounded-md px-3 py-1 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-accent {option.id === value ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}"
		>
			{option.label}
		</button>
	{/each}
</div>
