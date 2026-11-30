<!-- src/lib/components/assistants/AssistantFormHeader.svelte -->
<script>
	import { _ } from '$lib/i18n';
	import { Alert, Button, Icon } from '$lib/ui';

	/** @type {{ formState: 'edit' | 'create', assistantId: number | null, importError: string, onImportFile: (event: Event) => void }} */
	let { formState, assistantId = null, importError = '', onImportFile } = $props();

	/** @type {HTMLInputElement | null} */
	let fileInputRef = $state(null);

	function triggerFileInput() {
		if (fileInputRef) {
			fileInputRef.value = '';
			fileInputRef.click();
		}
	}
</script>

{#if formState === 'create' || importError}
	<div class="flex flex-col gap-3">
		{#if formState === 'create'}
			<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<p class="text-sm text-muted">
					{$_('assistants.form.import.hint', { default: 'Start from scratch, or bring in an assistant you exported before.' })}
				</p>
				<Button onclick={triggerFileInput}>
					<Icon name="upload" size={16} />{$_('assistants.form.import.button', { default: 'Import from JSON' })}
				</Button>
			</div>
		{/if}
		{#if importError}
			<Alert tone="danger" title={$_('assistants.form.import.error', { default: 'Import Error' })}>{importError}</Alert>
		{/if}
	</div>
{/if}

<input bind:this={fileInputRef} type="file" accept=".json" onchange={onImportFile} hidden />
