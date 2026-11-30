<script>
	/**
	 * Label, control and help or error text for one form control. The control goes in the
	 * default snippet and must use `id`; use the `ui-input` classes below for its look.
	 * @type {{ id: string, label: string, help?: string, error?: string, required?: boolean, class?: string, children?: import('svelte').Snippet }}
	 */
	let { id, label, help = '', error = '', required = false, class: className = '', children } = $props();
</script>

<script module>
	/** Classes for a text input, select or textarea inside a Field. */
	export const inputClass =
		'block w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm text-ink placeholder:text-muted focus:border-accent focus:ring-1 focus:ring-accent disabled:bg-sunken disabled:text-muted';
</script>

<div class="flex flex-col gap-1.5 {className}">
	<label for={id} class="text-sm font-semibold text-ink">
		{label}{#if required}<span class="text-danger" aria-hidden="true"> *</span>{/if}
	</label>
	{@render children?.()}
	{#if error}
		<p id="{id}-error" role="alert" class="text-xs text-danger">{error}</p>
	{:else if help}
		<p id="{id}-help" class="text-xs text-muted">{help}</p>
	{/if}
</div>
