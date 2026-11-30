<!-- src/lib/components/assistants/SingleFileSelector.svelte -->
<script>
	import { _ } from '$lib/i18n';
	import { Alert, Spinner } from '$lib/ui';
	import { apiFetch } from '$lib/services/apiClient';

	let {
		userFiles = [],
		selectedFilePath = $bindable(''),
		loading = false,
		error = '',
		formState,
		onFilesChanged
	} = $props();

	let fileUploadLoading = $state(false);
	let fileUploadError = $state('');

	/** @param {Event} event */
	async function handleFileUpload(event) {
		const input = event.target;
		if (
			!input ||
			!(input instanceof HTMLInputElement) ||
			!input.files ||
			input.files.length === 0
		)
			return;
		const file = input.files[0];
		if (!file) return;
		fileUploadLoading = true;
		fileUploadError = '';
		const formData = new FormData();
		formData.append('file', file);
		try {
			const response = await apiFetch('/files/upload', {
				method: 'POST',
				body: formData
			});
			if (!response.ok) {
				const errorText = await response.text();
				throw new Error(`API error: ${response.status} - ${errorText || 'Unknown error'}`);
			}
			const data = await response.json();
			await onFilesChanged?.();
			if (data.path) {
				selectedFilePath = data.path;
			}
			input.value = '';
		} catch (err) {
			if (err instanceof Error && err.message.startsWith('Session expired')) return;
			fileUploadError = err instanceof Error ? err.message : 'Failed to upload file';
		} finally {
			fileUploadLoading = false;
		}
	}
</script>

<div class="flex flex-col gap-3">
	<h4 class="text-sm font-semibold text-ink">
		{$_('assistants.form.singleFile.label', { default: 'Select File' })}
	</h4>
	{#if loading}
		<p class="flex items-center gap-2 text-sm text-muted" role="status"><Spinner />{$_('assistants.form.singleFile.loading', { default: 'Loading files...' })}</p>
	{:else if error}
		<Alert tone="danger" title={$_('assistants.form.singleFile.error', { default: 'Error loading files:' })}>{error}</Alert>
	{:else if userFiles.length === 0}
		<p class="text-sm text-muted">{$_('assistants.form.singleFile.noneFound', { default: 'No files found. Please upload a file.' })}</p>
	{:else}
		<div class="max-h-48 overflow-y-auto rounded-lg border border-line">
			{#each userFiles as file (file.path)}
				<label class="flex cursor-pointer items-center gap-2.5 border-b border-line px-3 py-2 last:border-b-0 {selectedFilePath === file.path ? 'bg-accent-soft' : 'hover:bg-canvas'}">
					<input type="radio" name="file-selector" value={file.path} bind:group={selectedFilePath} class="border-line text-accent focus:ring-accent" />
					<span class="min-w-0 flex-1 truncate text-sm text-ink">{file.name}</span>
				</label>
			{/each}
		</div>
		{#if !selectedFilePath && formState === 'edit'}
			<p class="text-xs text-danger">{$_('assistants.form.singleFile.required', { default: 'Please select a file' })}</p>
		{/if}
	{/if}
	<div class="flex flex-col gap-1.5">
		<label for="file-upload" class="text-xs font-semibold text-muted">{$_('assistants.form.singleFile.upload', { default: 'Upload New File' })}</label>
		<div class="flex flex-wrap items-center gap-2">
			<input
				id="file-upload"
				type="file"
				accept=".txt,.json,.md,.pdf,.doc,.docx"
				class="block min-w-0 flex-1 text-sm text-muted file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-solid file:border-line file:bg-surface file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-ink"
				onchange={handleFileUpload}
				disabled={fileUploadLoading}
			/>
			{#if fileUploadLoading}
				<span class="flex items-center gap-2 text-sm text-muted" role="status"><Spinner />{$_('assistants.form.singleFile.uploading', { default: 'Uploading...' })}</span>
			{/if}
		</div>
		{#if fileUploadError}
			<p role="alert" class="text-xs text-danger">{fileUploadError}</p>
		{/if}
	</div>
</div>
