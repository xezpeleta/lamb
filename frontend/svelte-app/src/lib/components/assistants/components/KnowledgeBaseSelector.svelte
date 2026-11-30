<!-- src/lib/components/assistants/KnowledgeBaseSelector.svelte -->
<script>
	import { _ } from '$lib/i18n';
	import { Alert, Spinner } from '$lib/ui';

	let {
		ownedKnowledgeBases = [],
		sharedKnowledgeBases = [],
		selectedKnowledgeBases = $bindable([]),
		loading = false,
		error = ''
	} = $props();

	let allKnowledgeBases = $derived([...ownedKnowledgeBases, ...sharedKnowledgeBases]);
</script>

{#snippet group(/** @type {string} */ labelId, /** @type {string} */ title, /** @type {any[]} */ list, /** @type {boolean} */ shared)}
	<div class="flex flex-col gap-1.5">
		<h5 id={labelId} class="text-xs font-semibold text-muted">{title}</h5>
		<div class="max-h-48 overflow-y-auto rounded-lg border border-line" role="group" aria-labelledby={labelId}>
			{#each list as kb (kb.id)}
				<label class="flex cursor-pointer items-center gap-2.5 border-b border-line px-3 py-2 last:border-b-0 hover:bg-canvas">
					<input type="checkbox" bind:group={selectedKnowledgeBases} value={kb.id} class="rounded border-line text-accent focus:ring-accent" />
					<span class="min-w-0 flex-1 truncate text-sm text-ink">{kb.name}</span>
					{#if shared}
						<span class="shrink-0 text-xs text-muted">
							{$_('assistants.form.knowledgeBases.shared', { values: { owner: kb.shared_by || 'Unknown' }, default: `Shared by ${kb.shared_by || 'Unknown'}` })}
						</span>
					{/if}
				</label>
			{/each}
		</div>
	</div>
{/snippet}

<div class="flex flex-col gap-2">
	<h4 class="text-sm font-semibold text-ink">
		{$_('assistants.form.knowledgeBases.label', { default: 'Knowledge Bases' })}
	</h4>
	{#if loading}
		<p class="flex items-center gap-2 text-sm text-muted" role="status"><Spinner />{$_('assistants.form.knowledgeBases.loading', { default: 'Loading knowledge bases...' })}</p>
	{:else if error}
		<Alert tone="danger" title={$_('assistants.form.knowledgeBases.error', { default: 'Error loading knowledge bases:' })}>{error}</Alert>
	{:else if allKnowledgeBases.length === 0}
		<p class="text-sm text-muted">{$_('assistants.form.knowledgeBases.noneFound', { default: 'No accessible knowledge bases found.' })}</p>
	{:else}
		{#if ownedKnowledgeBases.length > 0}
			{@render group('kb-owned-group-label', $_('assistants.form.knowledgeBases.myKB', { default: 'My Knowledge Bases' }), ownedKnowledgeBases, false)}
		{/if}
		{#if sharedKnowledgeBases.length > 0}
			{@render group('kb-shared-group-label', $_('assistants.form.knowledgeBases.sharedKB', { default: 'Shared Knowledge Bases' }), sharedKnowledgeBases, true)}
		{/if}
	{/if}
</div>
