<script>
	/**
	 * A value the teacher has to paste somewhere else (a URL, a key), with a copy button.
	 * @type {{ label: string, value: string, class?: string }}
	 */
	let { label, value, class: className = '' } = $props();
	import Icon from './Icon.svelte';

	let copied = $state(false);
	async function copy() {
		try {
			await navigator.clipboard.writeText(value);
			copied = true;
			setTimeout(() => (copied = false), 1500);
		} catch (_) {
			copied = false;
		}
	}
</script>

<div class="flex flex-col gap-1 {className}">
	<span class="text-xs font-semibold text-muted">{label}</span>
	<div class="flex min-w-0 items-center gap-1 rounded-lg border border-line bg-canvas py-0.5 pr-0.5 pl-2.5">
		<code class="min-w-0 flex-1 overflow-x-auto font-mono text-xs whitespace-nowrap text-ink select-all">{value}</code>
		<button type="button" onclick={copy} aria-label="Copy {label}" title="Copy" class="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-sunken hover:text-ink focus-visible:outline-2 focus-visible:outline-accent">
			<Icon name={copied ? 'check' : 'copy'} size={15} />
		</button>
	</div>
</div>
