<script>
	/** @type {{ size?: number, class?: string }} */
	let { size = 16, class: className = '' } = $props();
</script>

<svg class="animate-spin {className}" width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
	<circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" opacity="0.25" />
	<path fill="currentColor" opacity="0.75" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
</svg>
