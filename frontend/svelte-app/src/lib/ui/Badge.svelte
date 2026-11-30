<script>
	/**
	 * A status, never an action. `dot` adds the leading status dot.
	 * @type {{ tone?: 'neutral' | 'success' | 'warn' | 'danger' | 'ai', dot?: boolean, class?: string, children?: import('svelte').Snippet }}
	 */
	let { tone = 'neutral', dot = false, class: className = '', children } = $props();

	const tones = {
		neutral: 'bg-sunken text-muted',
		success: 'bg-success-soft text-success',
		warn: 'bg-warn-soft text-warn',
		danger: 'bg-danger-soft text-danger',
		ai: 'bg-ai-soft text-ai'
	};
</script>

<span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap {tones[tone]} {className}">
	{#if dot}<span class="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true"></span>{/if}
	{@render children?.()}
</span>
