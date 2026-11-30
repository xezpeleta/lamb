<!-- src/lib/components/assistants/ConfigurationPanel.svelte -->
<script>
	import { _ } from '$lib/i18n';
	import { Badge, Card, Field, Icon, inputClass } from '$lib/ui';
	import { tick } from 'svelte';
	import { assistantConfigStore } from '$lib/stores/assistantConfigStore';
	import { hasRagOptions } from '$lib/utils/ragProcessorHelpers.js';
	import {
		extractModelsMetadata
	} from '../logic/assistantFormUtils.svelte.js';
	import RagOptionsPanel from './RagOptionsPanel.svelte';
	import PromptFiltersPanel from './PromptFiltersPanel.svelte';

	let {
		formState,
		promptFilters = $bindable(null),
		systemPrompt = '',
		availableModels = [],
		isAdvancedMode = $bindable(false),
		promptProcessors = [],
		connectorsList = [],
		ragProcessors = [],
		selectedPromptProcessor = $bindable(''),
		selectedConnector = $bindable(''),
		selectedLlm = $bindable(''),
		selectedRagProcessor = $bindable(''),
		visionEnabled = $bindable(false),
		imageGenerationEnabled = $bindable(false),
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
		onFilesChanged,
		onchange,
		onragchange = undefined,
		/** Extra content for the model and knowledge card (the rubric selector). @type {import('svelte').Snippet | undefined} */
		knowledge = undefined,
		/** Extra content for the Advanced block (the prompt template). @type {import('svelte').Snippet | undefined} */
		advanced = undefined
	} = $props();

	let currentConnectorMetadata = $derived.by(() => {
		const connectorData = $assistantConfigStore?.systemCapabilities?.connectors?.[selectedConnector];
		return connectorData?.metadata || null;
	});

	let currentModelsMetadata = $derived.by(() => {
		const connectorData = $assistantConfigStore?.systemCapabilities?.connectors?.[selectedConnector];
		return extractModelsMetadata(connectorData) || [];
	});

	let currentModelMetadata = $derived(currentModelsMetadata.find((m) => m.id === selectedLlm) || null);
	let imageGenerationForced = $derived(currentModelMetadata?.forced_capabilities?.image_generation === true);
	let showRagOptions = $derived(hasRagOptions(selectedRagProcessor));
	let activeFilters = $derived(Array.isArray(promptFilters?.items) ? promptFilters.items.filter((/** @type {any} */ item) => item.enabled).length : 0);

	const switchTrack =
		"relative mt-0.5 h-5 w-9 shrink-0 rounded-full bg-line transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-surface after:transition-transform after:content-[''] peer-checked:after:translate-x-4";

	async function handleConnectorChange() {
		await tick();
		if (!availableModels.includes(selectedLlm)) {
			selectedLlm = availableModels.length > 0 ? availableModels[0] : '';
		}
		const connectorSupportsVision = currentConnectorMetadata?.capabilities?.vision_input === true;
		const connectorSupportsImageGen =
			currentConnectorMetadata?.capabilities?.image_generation === true;
		if (
			selectedConnector !== 'openai' &&
			selectedConnector !== 'banana_img' &&
			!connectorSupportsVision &&
			visionEnabled
		) {
			visionEnabled = false;
		}
		if (selectedConnector !== 'banana_img' && !connectorSupportsImageGen && imageGenerationEnabled) {
			imageGenerationEnabled = false;
		}
		if (connectorSupportsImageGen && currentConnectorMetadata?.capabilities?.image_generation) {
			imageGenerationEnabled = true;
		}
		onchange?.();
	}

</script>

<Card title={$_('assistants.form.modelSection.title', { default: 'Model and knowledge' })}>
	<div class="flex flex-col gap-4">
		<Field id="llm" label={$_('assistants.form.llm.label', { default: 'Language Model (LLM)' })}>
			<select id="llm" name="llm" bind:value={selectedLlm} onchange={onchange} disabled={availableModels.length === 0} class={inputClass}>
				{#if selectedLlm && !availableModels.includes(selectedLlm)}
					<option value={selectedLlm}>{selectedLlm} (saved preference)</option>
				{/if}
				{#if availableModels.length > 0}
					{#each availableModels as model (model)}
						<option value={model}>{model}</option>
					{/each}
				{:else}
					<option value="" disabled>{$_('assistants.form.llm.noneAvailable', { default: 'No models available for selected connector' })}</option>
				{/if}
			</select>
		</Field>

		{#if selectedConnector === 'openai' || selectedConnector === 'banana_img' || visionEnabled}
			<label class="flex cursor-pointer items-start gap-3">
				<input type="checkbox" bind:checked={visionEnabled} onchange={onchange} class="peer sr-only" />
				<span class={switchTrack} aria-hidden="true"></span>
				<span class="min-w-0">
					<span class="block text-sm font-semibold text-ink">{$_('assistants.form.vision.label', { default: 'Enable Vision Capability' })}</span>
					<span class="block text-xs text-muted">
						{#if selectedConnector === 'banana_img'}
							{$_('assistants.form.vision.imageToImageDescription', { default: 'Allow this assistant to accept images as input for image-to-image generation (editing, style transfer, etc.)' })}
						{:else}
							{$_('assistants.form.vision.description', { default: 'Allow this assistant to process images alongside text messages' })}
						{/if}
					</span>
				</span>
			</label>
		{/if}

		{#if selectedConnector === 'banana_img' || imageGenerationEnabled || currentConnectorMetadata?.capabilities?.image_generation}
			<label class="flex items-start gap-3 {imageGenerationForced ? 'cursor-default' : 'cursor-pointer'}">
				<input type="checkbox" bind:checked={imageGenerationEnabled} onchange={onchange} disabled={imageGenerationForced} class="peer sr-only" />
				<span class="{switchTrack} peer-disabled:opacity-60" aria-hidden="true"></span>
				<span class="min-w-0">
					<span class="flex items-center gap-1.5 text-sm font-semibold text-ink">
						{$_('assistants.form.imageGeneration.label', { default: 'Enable Image Generation' })}
						{#if imageGenerationForced}
							<span class="inline-flex text-warn" title={$_('assistants.form.imageGeneration.requiredForModel', { default: 'This capability is required for the selected model' })}>
								<Icon name="lock" size={14} />
							</span>
						{/if}
					</span>
					<span class="block text-xs text-muted">
						{#if imageGenerationForced}
							<span class="text-warn">{$_('assistants.form.imageGeneration.requiredForModelPrefix', { default: 'Required for this model - ' })}</span>
						{/if}
						{$_('assistants.form.imageGeneration.geminiDescription', { default: 'Allow this assistant to generate images using Google Gemini' })}
					</span>
				</span>
			</label>
		{/if}

		<Field id="rag-processor" label={$_('assistants.form.ragProcessor.label', { default: 'RAG Processor' })}>
			<select id="rag-processor" bind:value={selectedRagProcessor} onchange={() => { onchange?.(); onragchange?.(); }} class={inputClass}>
				{#each ragProcessors as processor (processor)}
					<option value={processor}>{processor.replace(/_/g, ' ').replace(/\b\w/g, (/** @type {string} */ l) => l.toUpperCase())}</option>
				{/each}
			</select>
		</Field>

		{#if showRagOptions}
			<RagOptionsPanel
				{selectedRagProcessor}
				bind:RAG_Top_k
				{ownedKnowledgeBases}
				{sharedKnowledgeBases}
				bind:selectedKnowledgeBases
				loadingKnowledgeBases={loadingKnowledgeBases}
				knowledgeBaseError={knowledgeBaseError}
				{userFiles}
				bind:selectedFilePath
				loadingFiles={loadingFiles}
				fileError={fileError}
				{formState}
				{onFilesChanged}
			/>
		{/if}

		{@render knowledge?.()}
	</div>
</Card>

<details bind:open={isAdvancedMode} class="group rounded-xl border border-line bg-surface">
	<summary class="flex cursor-pointer list-none items-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold text-ink focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
		<Icon name="chevronRight" size={16} class="text-muted transition-transform group-open:rotate-90" />
		{$_('assistants.detail.advanced', { default: 'Advanced' })}
		{#if activeFilters > 0}
			<Badge class="ml-auto">{$_('assistants.form.filters.active', { values: { count: activeFilters } })}</Badge>
		{/if}
	</summary>
	<div class="flex flex-col gap-4 border-t border-line px-5 py-4">
		<Field id="connector" label={$_('assistants.form.connector.label', { default: 'Connector' })} help={currentConnectorMetadata?.description || ''}>
			<select id="connector" name="connector" bind:value={selectedConnector} onchange={() => { onchange?.(); handleConnectorChange(); }} class={inputClass}>
				{#if selectedConnector && !connectorsList.includes(selectedConnector)}
					<option value={selectedConnector}>{selectedConnector} (saved preference)</option>
				{/if}
				{#each connectorsList as connectorName (connectorName)}
					<option value={connectorName}>{connectorName}</option>
				{/each}
			</select>
		</Field>

		<Field id="prompt-processor" label={$_('assistants.form.promptProcessor.label', { default: 'Prompt Processor' })}>
			<select id="prompt-processor" name="prompt_processor" bind:value={selectedPromptProcessor} onchange={onchange} class={inputClass}>
				{#each promptProcessors as processor (processor)}
					<option value={processor}>{processor}</option>
				{/each}
			</select>
		</Field>

		{#if showRagOptions}
			<RagOptionsPanel part="advanced" {selectedRagProcessor} bind:RAG_Top_k {formState} {onFilesChanged} />
		{/if}

		{@render advanced?.()}

		<PromptFiltersPanel bind:definition={promptFilters} isAdvancedMode={true} {systemPrompt} processor={selectedPromptProcessor} {onchange} />
	</div>
</details>
