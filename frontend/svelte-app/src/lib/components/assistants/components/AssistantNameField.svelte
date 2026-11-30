<!-- src/lib/components/assistants/AssistantNameField.svelte -->
<script>
	import { _ } from '$lib/i18n';
	import { Field, inputClass } from '$lib/ui';
	import { sanitizeName } from '$lib/utils/nameSanitizer';

	let {
		value = $bindable(''),
		formState,
		/** @type {(event: Event) => void} */
		oninput
	} = $props();

	let sanitizedNameInfo = $derived(sanitizeName(value));
	let showSanitizationPreview = $derived(formState === 'create' && sanitizedNameInfo.wasModified);
</script>

<Field
	id="assistant-name"
	label={$_('assistants.form.name.label', { default: 'Name' })}
	required
	help={formState === 'create' && !showSanitizationPreview && !value.trim()
		? $_('assistants.form.name.hint', { default: 'Special characters and spaces will be converted to underscores' })
		: ''}
>
	<input
		type="text"
		id="assistant-name"
		name="name"
		bind:value
		disabled={formState === 'edit'}
		oninput={formState === 'edit' ? undefined : oninput}
		class={inputClass}
		placeholder={$_('assistants.form.name.placeholder', { default: '' })}
	/>
	{#if showSanitizationPreview}
		<p class="text-xs text-muted">
			{$_('assistants.form.name.willBeSaved', { default: 'Will be saved as:' })}
			<code class="ml-1 rounded bg-sunken px-1.5 py-0.5 font-mono text-xs text-ink">{sanitizedNameInfo.sanitized}</code>
		</p>
	{/if}
</Field>
