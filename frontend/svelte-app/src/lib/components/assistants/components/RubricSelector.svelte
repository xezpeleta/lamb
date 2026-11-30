<!-- src/lib/components/assistants/RubricSelector.svelte -->
<script>
	import { _ } from '$lib/i18n';
	import { Alert, Badge, Icon, Spinner, inputClass } from '$lib/ui';

	let {
		rubrics = [],
		loading = false,
		error = '',
		selectedRubricId = $bindable(''),
		rubricFormat = $bindable('markdown')
	} = $props();

	let rubricSearchQuery = $state('');
	let filteredRubrics = $derived.by(() => {
		if (!rubricSearchQuery.trim()) return rubrics;
		const query = rubricSearchQuery.toLowerCase();
		return rubrics.filter(
			(rubric) =>
				rubric.title.toLowerCase().includes(query) ||
				(rubric.description && rubric.description.toLowerCase().includes(query))
		);
	});
</script>

<div class="flex flex-col gap-3">
	<h4 class="text-sm font-semibold text-ink">
		{$_('assistants.form.rubric.label', { default: 'Select Rubric' })}
	</h4>
	{#if loading}
		<p class="flex items-center gap-2 text-sm text-muted" role="status"><Spinner />{$_('assistants.form.rubric.loading', { default: 'Loading rubrics...' })}</p>
	{:else if error}
		<Alert tone="danger" title={$_('assistants.form.rubric.error', { default: 'Error loading rubrics:' })}>{error}</Alert>
	{:else if rubrics.length === 0}
		<p class="text-sm text-muted">
			{$_('assistants.form.rubric.noneFound', { default: 'No rubrics available.' })}
			<a href="/evaluaitor" class="font-semibold text-accent hover:underline" target="_blank">
				{$_('assistants.form.rubric.createLink', { default: 'Create a rubric' })}
			</a>
		</p>
	{:else}
		{@const selectedRubric = selectedRubricId ? rubrics.find((r) => r.rubric_id === selectedRubricId) : null}
		<div>
			<label for="rubric-search" class="sr-only">
				{$_('assistants.form.rubric.search.label', { default: 'Search rubrics' })}
			</label>
			<input
				type="text"
				id="rubric-search"
				bind:value={rubricSearchQuery}
				placeholder={$_('assistants.form.rubric.search.placeholder', { default: 'Search rubrics by title or description...' })}
				class={inputClass}
			/>
		</div>
		{#if selectedRubric}
			<p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
				<span>{$_('assistants.form.rubric.selected', { default: 'Selected:' })}</span>
				<span class="font-semibold text-ink">{selectedRubric.title}</span>
			</p>
		{/if}
		<ul class="max-h-80 overflow-y-auto rounded-lg border border-line">
			{#each filteredRubrics as rubric (rubric.rubric_id)}
				<li class="flex items-center gap-3 border-b border-line px-3 py-2 last:border-b-0 {selectedRubricId === rubric.rubric_id ? 'bg-accent-soft' : 'hover:bg-canvas'}">
					<label class="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
						<input type="radio" name="rubric-selector" value={rubric.rubric_id} bind:group={selectedRubricId} class="border-line text-accent focus:ring-accent" />
						<span class="min-w-0 flex-1">
							<span class="flex items-center gap-1.5 text-sm font-semibold text-ink">
								<span class="truncate">{rubric.title}</span>
								{#if rubric.is_showcase}<span title="Showcase rubric" class="inline-flex text-warn"><Icon name="star" size={14} /></span>{/if}
							</span>
							{#if rubric.description}<span class="block truncate text-sm text-muted">{rubric.description}</span>{/if}
						</span>
					</label>
					<Badge class="hidden sm:inline-flex">
						{rubric.is_mine ? $_('assistants.form.rubric.mine', { default: 'Mine' }) : $_('assistants.form.rubric.public', { default: 'Public' })}
					</Badge>
					<a href="/evaluaitor/{rubric.rubric_id}" target="_blank" rel="noopener noreferrer" class="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-accent hover:underline">
						{$_('assistants.form.rubric.view', { default: 'View' })}<Icon name="external" size={13} />
					</a>
				</li>
			{:else}
				<li class="px-3 py-4 text-center text-sm text-muted">
					{$_('assistants.form.rubric.noMatches', { default: 'No rubrics match your search.' })}
				</li>
			{/each}
		</ul>
		{#if !selectedRubricId}
			<p class="text-xs text-danger">{$_('assistants.form.rubric.required', { default: 'Please select a rubric' })}</p>
		{/if}
		<fieldset class="flex flex-col gap-1.5">
			<legend class="mb-1.5 text-sm font-semibold text-ink">
				{$_('assistants.form.rubric.format.label', { default: 'Rubric Format for LLM' })}
			</legend>
			<div class="flex flex-wrap gap-x-6 gap-y-2">
				<label class="flex cursor-pointer items-center gap-2 text-sm text-ink">
					<input type="radio" bind:group={rubricFormat} value="markdown" class="border-line text-accent focus:ring-accent" />
					{$_('assistants.form.rubric.format.markdown', { default: 'Markdown (table format)' })}
				</label>
				<label class="flex cursor-pointer items-center gap-2 text-sm text-ink">
					<input type="radio" bind:group={rubricFormat} value="json" class="border-line text-accent focus:ring-accent" />
					{$_('assistants.form.rubric.format.json', { default: 'JSON (structured data)' })}
				</label>
			</div>
			<p class="text-xs text-muted">
				{$_('assistants.form.rubric.format.help', { default: 'Choose the format that works best with your selected LLM. You can test both to see which produces better results.' })}
			</p>
		</fieldset>
	{/if}
</div>
