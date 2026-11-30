<script>
	/**
	 * The top of every page: title, one line of description, and the page's actions on the
	 * right. `crumbs` gives the way back from a detail page.
	 * @type {{
	 *   title: string,
	 *   description?: string,
	 *   crumbs?: { label: string, href: string }[],
	 *   class?: string,
	 *   meta?: import('svelte').Snippet,
	 *   actions?: import('svelte').Snippet
	 * }}
	 */
	let { title, description = '', crumbs = [], class: className = '', meta, actions } = $props();
	import Icon from './Icon.svelte';
</script>

<header class="flex flex-col gap-2 {className}">
	{#if crumbs.length}
		<nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-1 text-sm text-muted">
			{#each crumbs as crumb (crumb.href)}
				<a href={crumb.href} class="hover:text-ink hover:underline">{crumb.label}</a>
				<Icon name="chevronRight" size={14} />
			{/each}
			<span class="truncate font-medium text-ink" aria-current="page">{title}</span>
		</nav>
	{/if}
	<div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
		<div class="min-w-0">
			<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
				<h1 class="text-2xl leading-tight font-bold text-ink text-balance">{title}</h1>
				{@render meta?.()}
			</div>
			{#if description}<p class="mt-1 max-w-prose text-sm text-muted">{description}</p>{/if}
		</div>
		{#if actions}<div class="flex flex-wrap items-center gap-2">{@render actions()}</div>{/if}
	</div>
</header>
