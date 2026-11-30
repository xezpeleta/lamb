<!-- src/lib/components/assistants/RagOptionsPanel.svelte -->
<script>
	import { _ } from '$lib/i18n';
	import { Field, inputClass } from '$lib/ui';
	import { isKbBasedRag, isSingleFileRag } from '$lib/utils/ragProcessorHelpers.js';
	import KnowledgeBaseSelector from './KnowledgeBaseSelector.svelte';
	import SingleFileSelector from './SingleFileSelector.svelte';

	let {
		selectedRagProcessor = '',
		RAG_Top_k = $bindable(3),
		ownedKnowledgeBases = [],
		sharedKnowledgeBases = [],
		selectedKnowledgeBases = $bindable([]),
		loadingKnowledgeBases = false,
		knowledgeBaseError = '',
		userFiles = [],
		selectedFilePath = $bindable(''),
		loadingFiles = false,
		fileError = '',
		formState,
		onFilesChanged,
		/** Which half to render: the knowledge selector (main card) or the retrieval settings (Advanced). @type {'knowledge' | 'advanced'} */
		part = 'knowledge'
	} = $props();

	let showKbSelector = $derived(isKbBasedRag(selectedRagProcessor));
	let showFileSelector = $derived(isSingleFileRag(selectedRagProcessor));
	let showTopK = $derived(isKbBasedRag(selectedRagProcessor));
</script>

{#if part === 'advanced'}
	{#if showTopK}
		<Field id="rag-top-k" label={$_('assistants.form.ragTopK.label', { default: 'RAG Top K' })} help={$_('assistants.form.ragTopK.help', { default: 'Number of relevant documents to retrieve (1-10).' })}>
			<input type="number" id="rag-top-k" name="RAG_Top_k" bind:value={RAG_Top_k} min="1" max="10" class="{inputClass} max-w-24 tabular-nums" />
		</Field>
	{/if}
{:else}
	{#if showKbSelector}
		<KnowledgeBaseSelector
			{ownedKnowledgeBases}
			{sharedKnowledgeBases}
			bind:selectedKnowledgeBases
			loading={loadingKnowledgeBases}
			error={knowledgeBaseError}
		/>
	{/if}
	{#if showFileSelector}
		<SingleFileSelector
			{userFiles}
			bind:selectedFilePath
			loading={loadingFiles}
			error={fileError}
			{formState}
			{onFilesChanged}
		/>
	{/if}
{/if}
