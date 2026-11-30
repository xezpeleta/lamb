<script>
	/**
	 * A titled block of content on the page surface. One flat style: no tinted or gradient cards.
	 * @type {{ title?: string, padded?: boolean, class?: string, aside?: import('svelte').Snippet, children?: import('svelte').Snippet }}
	 */
	let { title = '', padded = true, class: className = '', aside, children } = $props();
</script>

<section class="rounded-xl border border-line bg-surface {className}">
	{#if title || aside}
		<div class="flex items-center justify-between gap-3 px-5 pt-4 {padded ? '' : 'pb-3'}">
			<h2 class="text-sm font-bold text-ink">{title}</h2>
			{@render aside?.()}
		</div>
	{/if}
	<div class={padded ? 'px-5 py-4' : ''}>{@render children?.()}</div>
</section>
