<script>
	/**
	 * What a list shows when it has nothing: one sentence and, when it helps, the action that fills it.
	 * @type {{ title: string, description?: string, class?: string, children?: import('svelte').Snippet }}
	 */
	let { title, description = '', class: className = '', children } = $props();
</script>

<div class="flex flex-col items-center gap-2 px-6 py-10 text-center {className}">
	<p class="text-sm font-semibold text-ink">{title}</p>
	{#if description}<p class="max-w-prose text-sm text-muted">{description}</p>{/if}
	{#if children}<div class="mt-2 flex flex-wrap justify-center gap-2">{@render children()}</div>{/if}
</div>
