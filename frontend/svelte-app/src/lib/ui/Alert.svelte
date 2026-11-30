<script>
	/**
	 * An inline message about the state of the page: an error, a warning, a success, a note.
	 * @type {{ tone?: 'danger' | 'warn' | 'success' | 'info', title?: string, class?: string, children?: import('svelte').Snippet, actions?: import('svelte').Snippet }}
	 */
	let { tone = 'info', title = '', class: className = '', children, actions } = $props();

	const tones = {
		danger: 'border-danger/30 bg-danger-soft text-danger',
		warn: 'border-warn/30 bg-warn-soft text-warn',
		success: 'border-success/30 bg-success-soft text-success',
		info: 'border-line bg-sunken text-ink'
	};
</script>

<div role={tone === 'danger' ? 'alert' : 'status'} class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border px-4 py-3 text-sm {tones[tone]} {className}">
	<div class="min-w-0">
		{#if title}<strong class="font-semibold">{title}</strong>{' '}{/if}{@render children?.()}
	</div>
	{@render actions?.()}
</div>
