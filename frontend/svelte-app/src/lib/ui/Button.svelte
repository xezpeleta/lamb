<script>
	/**
	 * The only button. One `primary` per screen; everything else is `secondary` or `ghost`.
	 * `danger` is for the confirming step of a destructive action, never for a toolbar.
	 * Renders a link when `href` is given.
	 * @type {{
	 *   variant?: 'primary' | 'secondary' | 'ghost' | 'ai' | 'danger',
	 *   size?: 'sm' | 'md',
	 *   iconOnly?: boolean,
	 *   href?: string,
	 *   class?: string,
	 *   children?: import('svelte').Snippet,
	 *   [key: string]: any
	 * }}
	 */
	let { variant = 'secondary', size = 'md', iconOnly = false, href = undefined, class: className = '', children, ...rest } = $props();

	const variants = {
		primary: 'bg-primary text-primary-ink border-primary hover:bg-primary-hover hover:border-primary-hover',
		secondary: 'bg-surface text-ink border-line hover:border-muted',
		ghost: 'bg-transparent text-ink border-transparent hover:bg-sunken',
		ai: 'bg-ai-soft text-ai border-ai-soft hover:border-ai',
		danger: 'bg-danger text-surface border-danger hover:opacity-90'
	};
	let classes = $derived(
		`inline-flex items-center justify-center gap-1.5 rounded-lg border font-semibold whitespace-nowrap cursor-pointer select-none
		focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent
		disabled:opacity-50 disabled:cursor-default aria-disabled:opacity-50 aria-disabled:pointer-events-none
		${size === 'sm' ? 'h-7 text-xs' : 'h-9 text-sm'} ${iconOnly ? (size === 'sm' ? 'w-7' : 'w-9') : size === 'sm' ? 'px-2' : 'px-3'}
		${variants[variant]} ${className}`
	);
</script>

{#if href}
	<a {href} class={classes} {...rest}>{@render children?.()}</a>
{:else}
	<button type="button" class={classes} {...rest}>{@render children?.()}</button>
{/if}
