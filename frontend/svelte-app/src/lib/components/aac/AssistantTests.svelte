<script>
	import { onMount } from 'svelte';
	import {
		getScenarios, createScenario, deleteScenario,
		runTests, getRuns, evaluateRun, getEvaluations
	} from '$lib/services/testService';
	import { _ } from 'svelte-i18n';
	import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
	import { Alert, Badge, Button, Dialog, EmptyState, Field, Icon, Menu, Segmented, Spinner, inputClass } from '$lib/ui';
    import { locale } from 'svelte-i18n';
    import { executionText } from '$lib/utils/aacExecutionText';
    const evaluationLabels = $derived(executionText($locale));

	/** @type {{ assistantId: number, onLaunchSkill?: (skill: string) => void }} */
	let { assistantId, onLaunchSkill = () => {} } = $props();

	/** @type {Array} */
	let scenarios = $state([]);
	/** @type {Array} */
	let runs = $state([]);
	/** @type {Array} */
	let evaluations = $state([]);

	let loading = $state(true);
	let running = $state(false);
	let error = $state('');

	// Add scenario form
	let showAddForm = $state(false);
	let newTitle = $state('');
	let newMessage = $state('');
	let newType = $state('single_turn');
	let newExpected = $state('');

	// Evaluation form
	let evaluatingRunId = $state(null);
	let evalVerdict = $state('');
	let evalNotes = $state('');

	// Expanded run detail
    /** @type {string|null} */
	let expandedRunId = $state(null);

	// --- Delete Scenario Confirmation Modal ---
	let showDeleteScenarioModal = $state(false);
	/** @type {number | null} */
	let scenarioToDelete = $state(null);

	onMount(() => {
		expandedRunId = new URLSearchParams(window.location.search).get('aacRun');
		void loadData();
		// LAMB LEGATUS added, ran or evaluated this assistant's tests: show them.
		/** @param {Event} event */
		const reload = (event) => {
			const changed = /** @type {CustomEvent} */ (event).detail?.assistantId;
			if (changed === undefined || Number(changed) === Number(assistantId)) void loadData();
		};
		window.addEventListener('lamb-tests-changed', reload);
		return () => window.removeEventListener('lamb-tests-changed', reload);
	});

	async function loadData() {
		loading = true;
		error = '';
		try {
			[scenarios, runs, evaluations] = await Promise.all([
				getScenarios(assistantId),
				getRuns(assistantId),
				getEvaluations(assistantId),
			]);
		} catch (e) {
			error = e.message;
		}
		loading = false;
	}

	async function handleAddScenario() {
		if (!newTitle.trim() || !newMessage.trim()) return;
		try {
			await createScenario(assistantId, {
				title: newTitle,
				message: newMessage,
				scenario_type: newType,
				expected_behavior: newExpected,
			});
			showAddForm = false;
			newTitle = ''; newMessage = ''; newExpected = '';
			await loadData();
		} catch (e) {
			error = e.message;
		}
	}

	async function handleDeleteScenario(scenarioId) {
		scenarioToDelete = scenarioId;
		showDeleteScenarioModal = true;
	}

	async function confirmDeleteScenario() {
		if (!scenarioToDelete) return;
		showDeleteScenarioModal = false;
		const id = scenarioToDelete;
		scenarioToDelete = null;
		try {
			await deleteScenario(assistantId, id);
			await loadData();
		} catch (e) {
			error = e.message;
		}
	}

	async function handleRunAll(bypass = false) {
		running = true;
		error = '';
		try {
			await runTests(assistantId, { bypass });
			await loadData();
		} catch (e) {
			error = e.message;
		}
		running = false;
	}

	async function handleRunSingle(scenarioId, bypass = false) {
		running = true;
		error = '';
		try {
			await runTests(assistantId, { scenarioId, bypass });
			await loadData();
		} catch (e) {
			error = e.message;
		}
		running = false;
	}

	async function handleEvaluate() {
		if (!evaluatingRunId || !evalVerdict) return;
		try {
			await evaluateRun(assistantId, evaluatingRunId, {
				verdict: evalVerdict,
				notes: evalNotes,
			});
			evaluatingRunId = null;
			evalVerdict = ''; evalNotes = '';
			await loadData();
		} catch (e) {
			error = e.message;
		}
	}

	function getEvalForRun(runId) {
		return evaluations.find(e => e.test_run_id === runId);
	}

	function getScenarioTitle(scenarioId) {
		const s = scenarios.find(s => s.id === scenarioId);
		return s ? s.title : scenarioId?.slice(0, 8) || 'Ad-hoc';
	}

	function toggleRunDetail(runId) {
		expandedRunId = expandedRunId === runId ? null : runId;
	}

	/** @type {Record<string, { label: string, tone: 'neutral' | 'warn' }>} */
	const TYPE_BADGES = {
		single_turn: { label: 'Normal', tone: 'neutral' },
		multi_turn: { label: 'Multi', tone: 'neutral' },
		adversarial: { label: 'Adversarial', tone: 'warn' },
	};

	/** @type {Record<string, { label: string, tone: 'success' | 'danger' | 'warn' }>} */
	const VERDICT_BADGES = {
		good: { label: 'Good', tone: 'success' },
		bad: { label: 'Bad', tone: 'danger' },
		mixed: { label: 'Mixed', tone: 'warn' },
	};

	function closeEvaluation() {
		evaluatingRunId = null;
		evalVerdict = '';
		evalNotes = '';
	}

	/** @param {any} scenario @param {string} action */
	function runScenarioAction(scenario, action) {
		if (action === 'debug') handleRunSingle(scenario.id, true);
		else if (action === 'delete') handleDeleteScenario(scenario.id);
	}
</script>
{#if !loading && !error}<span hidden data-aac-resource="assistant" data-aac-id={assistantId} data-aac-tab="tests"></span>{/if}

<div class="flex flex-col gap-5">
	{#if error}
		<Alert tone="danger">
			{error}
			{#snippet actions()}<Button size="sm" onclick={() => error = ''}>dismiss</Button>{/snippet}
		</Alert>
	{/if}

	{#if loading}
		<p class="flex items-center gap-2 py-6 text-sm text-muted" role="status"><Spinner />Loading tests...</p>
	{:else}
		<section class="overflow-hidden rounded-xl border border-line bg-surface">
			<div class="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
				<h2 class="text-sm font-bold text-ink">
					{$_('assistantTestCases.title')} <span class="ml-1 font-medium text-muted tabular-nums">({scenarios.length})</span>
				</h2>
				<Button size="sm" onclick={() => showAddForm = !showAddForm} aria-expanded={showAddForm}>
					<Icon name="plus" size={14} />{$_('assistantTestCases.add')}
				</Button>
			</div>

			{#if showAddForm}
				<div data-aac-edit-form class="flex flex-col gap-3 border-t border-line bg-canvas px-5 py-4">
					<Field id="test-case-title" label="Title">
						<input id="test-case-title" bind:value={newTitle} placeholder="Title (e.g., 'Basic question about topic')" class={inputClass} />
					</Field>
					<Field id="test-case-message" label="Student message / test prompt">
						<textarea id="test-case-message" bind:value={newMessage} placeholder="Student message / test prompt" rows="2" class={inputClass}></textarea>
					</Field>
					<div class="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
						<Field id="test-case-type" label="Type">
							<select id="test-case-type" bind:value={newType} class={inputClass}>
								<option value="single_turn">Normal</option>
								<option value="multi_turn">Multi-turn</option>
								<option value="adversarial">Adversarial</option>
							</select>
						</Field>
						<Field id="test-case-expected" label="Expected behavior (optional)">
							<input id="test-case-expected" bind:value={newExpected} placeholder="Expected behavior (optional)" class={inputClass} />
						</Field>
					</div>
					<div class="flex gap-2">
						<Button onclick={handleAddScenario} disabled={!newTitle.trim() || !newMessage.trim()}>Add</Button>
						<Button variant="ghost" onclick={() => showAddForm = false}>Cancel</Button>
					</div>
				</div>
			{/if}

			{#if scenarios.length === 0}
				<EmptyState class="border-t border-line" title={$_('assistantTestCases.empty')} />
			{:else}
				<ul class="border-t border-line">
					{#each scenarios as s}
						{@const type = TYPE_BADGES[s.scenario_type] || TYPE_BADGES.single_turn}
						<li class="flex items-center gap-3 border-b border-line px-5 py-3 last:border-b-0">
							<div class="min-w-0 flex-1">
								<div class="truncate text-sm font-semibold text-ink">{s.title}</div>
								<p class="truncate text-sm text-muted">{s.messages?.[0]?.content || ''}</p>
							</div>
							<Badge tone={type.tone} class="hidden sm:inline-flex">{type.label}</Badge>
							<Button size="sm" onclick={() => handleRunSingle(s.id, false)} disabled={running} title="Run with real LLM"><Icon name="play" size={13} />Run</Button>
							<Menu
								class="shrink-0"
								label="Actions"
								items={[
									{ id: 'debug', label: 'Debug', disabled: running },
									{ id: 'delete', label: $_('assistantTestCases.delete'), danger: true, separatorBefore: true }
								]}
								onselect={(action) => runScenarioAction(s, action)}
							/>
						</li>
					{/each}
				</ul>
				<div class="flex flex-wrap gap-2 border-t border-line px-5 py-3">
					<Button variant="primary" onclick={() => handleRunAll(false)} disabled={running || scenarios.length === 0}>
						{#if running}<Spinner />Running...{:else}<Icon name="play" size={14} />Run All{/if}
					</Button>
					<Button onclick={() => handleRunAll(true)} disabled={running || scenarios.length === 0} title="Debug bypass (zero tokens)">
						{running ? 'Running...' : 'Debug All (bypass)'}
					</Button>
					<Button variant="ai" onclick={() => onLaunchSkill('test-and-evaluate')}>
						<Icon name="spark" size={15} />Test & Evaluate with Agent
					</Button>
				</div>
			{/if}
		</section>

		{#if runs.length > 0}
			<section class="overflow-hidden rounded-xl border border-line bg-surface">
				<h2 class="px-5 py-3 text-sm font-bold text-ink">
					Test Runs <span class="ml-1 font-medium text-muted tabular-nums">({runs.length})</span>
				</h2>
				<ul class="border-t border-line">
					{#each runs as run}
						{@const evalResult = getEvalForRun(run.id)}
						<li class="border-b border-line last:border-b-0">
							<div class="flex items-center gap-2 pr-5 hover:bg-canvas">
								<button
									type="button"
									class="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-3 pl-5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
									aria-expanded={expandedRunId === run.id}
									onclick={() => toggleRunDetail(run.id)}
								>
									<Icon name={expandedRunId === run.id ? 'chevronDown' : 'chevronRight'} size={16} class="text-muted" />
									<span class="min-w-0 flex-1">
										<span class="block truncate text-sm font-semibold text-ink">{getScenarioTitle(run.scenario_id)}</span>
										<span class="block truncate text-xs text-muted tabular-nums">{run.model_used} · {run.token_usage?.total_tokens || 0} tok · {Math.round(run.elapsed_ms || 0)}ms</span>
									</span>
								</button>
								{#if evalResult}
									{@const vb = VERDICT_BADGES[evalResult.verdict]}
									{#if vb}<Badge tone={vb.tone}>{vb.label}</Badge>{/if}
									<span class="hidden text-xs sm:inline {evalResult.evaluator === 'legatus' ? 'text-ai' : 'text-muted'}">{evalResult.evaluator === 'legatus' ? evaluationLabels.legatus : evaluationLabels.human}</span>
								{:else}
									<Button size="sm" onclick={() => { evaluatingRunId = run.id; }}>Evaluate</Button>
								{/if}
							</div>

							{#if expandedRunId === run.id}
								<div class="flex flex-col gap-3 border-t border-line bg-canvas px-5 py-4 text-sm">
									<div>
										<div class="text-xs font-semibold text-muted">Input:</div>
										<div class="mt-1 rounded-lg border border-line bg-surface p-2.5 font-mono text-xs whitespace-pre-wrap text-ink">{run.input_messages?.map((/** @type {any} */ m) => `[${m.role}] ${m.content}`).join('\n') || ''}</div>
									</div>
									<div>
										<div class="text-xs font-semibold text-muted">Response:</div>
										<div class="mt-1 max-h-72 overflow-y-auto rounded-lg border border-line bg-surface p-2.5 text-sm whitespace-pre-wrap text-ink">{run.response || '(no response)'}</div>
									</div>
									{#if evalResult?.notes}
										<p class="text-xs text-muted">Notes: {evalResult.notes}</p>
									{/if}
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	{/if}
</div>

<Dialog open={!!evaluatingRunId} title="Evaluate Test Run" onclose={closeEvaluation} size="sm" id="evaluate-run">
	<form id="evaluate-run-form" class="flex flex-col gap-3" onsubmit={(e) => { e.preventDefault(); handleEvaluate(); }}>
		<Segmented
			class="self-start"
			label="Verdict"
			options={['good', 'bad', 'mixed'].map((v) => ({ id: v, label: VERDICT_BADGES[v].label }))}
			value={evalVerdict}
			onchange={(v) => (evalVerdict = v)}
		/>
		<textarea bind:value={evalNotes} aria-label="Notes (optional)" placeholder="Notes (optional)" rows="3" class={inputClass}></textarea>
	</form>
	{#snippet footer()}
		<Button onclick={closeEvaluation}>Cancel</Button>
		<Button variant="primary" type="submit" form="evaluate-run-form" disabled={!evalVerdict}>Submit</Button>
	{/snippet}
</Dialog>

<!-- Delete Scenario Confirmation Modal -->
<ConfirmationModal
    bind:isOpen={showDeleteScenarioModal}
    title={$_('assistantTestCases.delete')}
    message={$_('assistantTestCases.confirmDelete')}
    confirmText="Delete"
    variant="danger"
    onconfirm={confirmDeleteScenario}
    oncancel={() => { showDeleteScenarioModal = false; scenarioToDelete = null; }}
/>
