<!-- src/lib/components/assistants/FormActions.svelte -->
<script>
	import { _ } from '$lib/i18n';
	import { Alert, Button, Spinner } from '$lib/ui';
	import { assistantConfigStore } from '$lib/stores/assistantConfigStore';

	let {
		formState,
		formLoading = false,
		formError = '',
		successMessage = '',
		oncancel
	} = $props();
</script>

{#if formError}
	<Alert tone="danger">Error: {formError}</Alert>
{/if}
{#if successMessage && formState !== 'edit'}
	<Alert tone="success">{successMessage}</Alert>
{/if}

<div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
	{#if formState === 'edit'}
		<Button onclick={oncancel} disabled={formLoading}>{$_('common.cancel', { default: 'Cancel' })}</Button>
	{/if}
	<Button
		variant="primary"
		type="submit"
		form="assistant-form-main"
		disabled={formLoading || (formState === 'create' && !$assistantConfigStore.systemCapabilities)}
	>
		{#if formLoading}
			<Spinner />{$_('common.saving', { default: 'Saving...' })}
		{:else if formState === 'create'}
			{$_('common.save', { default: 'Save' })}
		{:else}
			{$_('common.saveChanges', { default: 'Save Changes' })}
		{/if}
	</Button>
</div>
