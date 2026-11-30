<script>
    import { base } from '$app/paths';
    import { workspaceText } from '$lib/utils/moodleChartWorkspaceText';
    import { locale } from 'svelte-i18n';
	import { onMount, onDestroy, tick } from 'svelte';
	import { _ } from 'svelte-i18n';
	import { sidebarBusy, sidebarOpen, startupSessions, openTabs } from '$lib/stores/aacStore.svelte';
	import { splitCanvasContent, canvasFromMessages } from '$lib/utils/aacCanvas.js';
	import { sendMessageStream, getSession, sendMessage } from '$lib/services/aacService';
	import { renderMarkdownWithMath } from '$lib/utils/renderMarkdown.js';
    import { agentWelcome } from '$lib/utils/aacWelcome.js';
    import { turnEndText } from '$lib/utils/aacTurnStatus.js';
    import AacExecution from './AacExecution.svelte';
    import { Button, Dialog, Icon, Spinner } from '$lib/ui';

	// Abort any in-flight stream when the component unmounts so the fetch
	// and getReader() loop stop running in the background (#352, H3).
	/** @type {AbortController|null} */
	let streamAbort = null;
	let isMounted = true;

	/** @type {{ sessionId: string, firstMessage?: string, resumed?: boolean, skillStartup?: boolean }} */
	let { sessionId, firstMessage = '', resumed = false, skillStartup = false } = $props();

	/** @type {Array<{role: string, content: string}>} */
	let messages = $state([]);

	/** @type {string} */
	let inputText = $state('');

	/** @type {boolean} */
	let loading = $state(false);
	let historyLoading = $state(resumed && !firstMessage && !skillStartup);
	$effect(() => { sidebarBusy.set(loading || historyLoading); });

	/** @type {string} */
	let statusText = $state('');
    let lastActivity = $state('');
    let activityStarted = $state(0);
    let activitySeconds = $state(0);
    $effect(() => {
        if (!loading) return;
        const timer = setInterval(() => {
            activitySeconds = Math.floor((Date.now() - activityStarted) / 1000);
        }, 1000);
        return () => clearInterval(timer);
    });
    function beginProgress() {
        lastActivity = '';
        doneText = '';
        updateProgress({status: 'thinking'});
    }
    // After a turn: say the agent has stopped and what it waits for, in the session language.
    let doneText = $state('');
    function finishTurn() {
        const last = messages[messages.length - 1];
        doneText = !stopped && last?.role === 'assistant' ? turnEndText(/** @type {any} */ (responsePolicy)?.effective_language, !!approval) : '';
    }
    let responsePolicy = $state(null);
    let advancedMode = $state(false);
    let approval = $state(null);
    let editingApproval = $state(null);
    let charts = $state([]);
    /** @type {any} */
    let execution = $state(null);
    function loadApproval(session) {
        execution = session.execution || null;
        charts = session.charts || [];
        approval = session.approval || null;
        advancedMode = session.advanced_mode === true;
        if (editingApproval?.action_id !== approval?.action_id) editingApproval = null;
    }
    async function decideApproval(decision) {
        if (!approval || loading || historyLoading) return;
        if (decision === 'edit') {
            editingApproval = approval;
            await tick();
            inputEl?.focus();
            return;
        }
        const selected = approval;
        await handleSend({decision, action_id: selected.action_id},
            decision === 'approve' ? selected.approve_label : selected.cancel_label);
    }
    function toolActivity(command) {
        if (advancedMode) return command || 'Using a tool…';
        const language = responsePolicy?.effective_language || 'en';
        const terms = {
            en: ['Working with Moodle', 'Working with assistants', 'Working with knowledge bases', 'Using a tool'],
            es: ['Trabajando con Moodle', 'Trabajando con asistentes', 'Trabajando con bases de conocimiento', 'Usando una herramienta'],
            ca: ['Treballant amb Moodle', 'Treballant amb assistents', 'Treballant amb bases de coneixement', 'Utilitzant una eina'],
            eu: ['Moodle-rekin lanean', 'Laguntzaileekin lanean', 'Ezagutza-baseekin lanean', 'Tresna erabiltzen']
        };
        const labels = terms[language] || terms.en;
        const text = command || '';
        return labels[text.startsWith('moodle ') ? 0 : /(?:^| )assistant /.test(text) ? 1 : /(?:^| )kb /.test(text) ? 2 : 3] + '…';
    }
    const languageNames = {en:'English',es:'Español',ca:'Català',eu:'Euskara'};
    function updateProgress(event) {
        if (event.status === 'execution') { execution = event.execution; return; }
        if (event.status === 'chart') {
            if (!charts.some(c => c.id === event.chart_id)) charts = [...charts, {id:event.chart_id, title:event.title}];
            window.dispatchEvent(new CustomEvent('moodle-charts-changed'));
            return;
        }
        if (event.status === 'approval') { approval = event.approval; editingApproval = null; return; }
        if (event.status === 'tests_changed') {
            // Saved test cases or runs changed: an open test tab for that assistant reloads.
            window.dispatchEvent(new CustomEvent('lamb-tests-changed', { detail: { assistantId: event.assistant_id } }));
            return;
        }
        if (event.status === 'preferences') { advancedMode = event.advanced_mode === true; return; }
        if (event.status === 'policy') { responsePolicy = event.policy; return; }
        if (stopped) return;
        activityStarted = Date.now();
        activitySeconds = 0;
        if (event.status === 'thinking') {
            statusText = lastActivity ? 'Reviewing the tool result…' : 'Preparing a response…';
        } else if (event.status === 'tool') {
            statusText = toolActivity(event.command);
        } else if (event.status === 'tool_done') {
            lastActivity = `${event.awaiting_user_confirmation ? 'Awaiting your approval; not executed' : event.success ? 'Tool completed' : 'Tool reported a problem'}: ${toolActivity(event.command)}`;
            statusText = 'Reviewing the tool result…';
        } else if (event.status === 'responding') {
            statusText = '';
        }
        scrollToBottom();
    }

    let sessionTitle = $state('New conversation');
    let stopped = $state(false);
    async function refreshSessionInfo() {
        try {
            const session = await getSession(sessionId);
            if(!isMounted)return;
            responsePolicy=session.skill_info?.response_language_policy || null;
            loadApproval(session);
            sessionTitle=session.display_title || session.title || 'New conversation';
            openTabs.update(tabs=>tabs.map(t=>t.id===sessionId?{...t,title:sessionTitle}:t));
        } catch (_) { /* transcript remains usable if metadata refresh fails */ }
    }
    function stopResponse() {
        stopped=true;
        statusText='Stopped';
        streamAbort?.abort();
    }


	/** @type {HTMLElement|null} */
	let scrollContainer = null;

	/** @type {HTMLTextAreaElement|null} */
	let inputEl = null;

	/** @type {Object|null} */
	let lastStats = $state(null);

	/** @type {boolean} */
	let showStats = $state(false);

	// Derive the latest canvas from the transcript, never mutate state while rendering.
	let dismissedCanvas = $state(null);
    let canvasOpen = $state(false);
    async function expandCanvas() {
        canvasOpen = true;
        await tick();
        /** @type {HTMLElement | null} */ (document.querySelector('[data-canvas-back]'))?.focus();
    }
	let latestCanvas = $derived(canvasFromMessages(messages));
	let canvasData = $derived(latestCanvas?.key === dismissedCanvas ? null : latestCanvas);
    $effect(() => { if (!canvasData) canvasOpen = false; });

	function renderAssistantMessage(content) {
		return renderMarkdown(splitCanvasContent(content).text);
	}

	onMount(async () => {
		if (skillStartup) {
            startupSessions.update(ids => { const next = new Set(ids); next.delete(sessionId); return next; });
			// New skill session — trigger startup stream immediately
			await triggerSkillStartup();
		} else if (firstMessage) {
			messages = [{ role: 'assistant', content: firstMessage }];
		} else if (resumed) {
			// Resumed session — load history, hide internal [System:...] messages.
			// Skip writes if the user navigated away while getSession was in flight
			// (rapid tab switching destroys this component before resolution). (#352, H5)
			try {
				const session = await getSession(sessionId);
				if (!isMounted) return;
                responsePolicy=session.skill_info?.response_language_policy || null;
            loadApproval(session);
            sessionTitle=session.display_title || session.title || 'New conversation';
				const conv = (session.conversation || []).filter(
					m => (m.role === 'user' && !(m.content || '').startsWith('[System:') && !(m.content || '').startsWith('[Application workflow instructions]'))
					  || (m.role === 'assistant' && m.content && !m.tool_calls)
				).map(m => ({ role: m.role, content: m.content || '' }));
				if (conv.length > 0) {
					messages = conv;
				} else {
                    const language = session.skill_info?.response_language_policy?.effective_language || session.skill_info?.ui_language || 'en';
                    messages = [{ role: 'assistant', content: agentWelcome(language) }];
				}
			} catch (e) {
				if (!isMounted) return;
				if (e instanceof Error && e.message.startsWith('Session expired')) return;
				messages = [{ role: 'system', content: `Error loading session: ${e.message}` }];
			} finally {
				if (isMounted) historyLoading = false;
			}
		}

		if (!isMounted) return;
		await tick();
		scrollToBottom();
		inputEl?.focus();
	});


	async function triggerSkillStartup() {
		loading = true;
        stopped = false;
        beginProgress();
		let streamIdx = messages.length;
		messages = [...messages, { role: 'assistant', content: '' }];
		await tick();

		streamAbort?.abort();
		streamAbort = new AbortController();
		try {
			await sendMessageStream(
				sessionId,
				'[System: Skill startup]',
				(chunk) => {
					statusText = '';
					messages[streamIdx] = { ...messages[streamIdx], content: messages[streamIdx].content + chunk };
					messages = messages;
					scrollToBottom();
				},
				(stats) => { lastStats = stats; statusText = ''; void refreshSessionInfo(); },
				(err) => { messages[streamIdx] = { role: 'system', content: `Error: ${err}` }; messages = messages; },
				updateProgress,
				streamAbort.signal,
			);
		} catch (e) {
			if (isMounted && e?.name !== 'AbortError') {
				messages[streamIdx] = { role: 'system', content: `Error: ${e.message}` };
				messages = messages;
			}
		} finally {
			// Defensive: guarantee loading flag is cleared even if anything
			// above throws unexpectedly. (#352, Pattern A)
			if (isMounted) loading = false;
		}
		if (!isMounted) return;
		finishTurn();
		await tick();
		scrollToBottom();
		inputEl?.focus();
	}

	async function handleSend(decision = null, decisionText = null) {
		const text = decisionText || inputText.trim();
		if (!text || loading || historyLoading) return;

        // DOM click events are not approval decisions.
        if (!decision?.action_id) decision = editingApproval ? {action_id: editingApproval.action_id, decision: 'edit'} : null;
        approval = null;
        editingApproval = null;

		// Send the user's exact reply so resumed approvals and cancellations
		// reach the server's confirmation classifier without a hidden prefix.

		messages = [...messages, { role: 'user', content: text }];
		inputText = '';
		loading = true;
        stopped = false;
        beginProgress();
		lastStats = null;

		await tick();
		scrollToBottom();

		// Add empty assistant message that will be filled by streaming
		let streamIdx = messages.length;
		messages = [...messages, { role: 'assistant', content: '' }];
		await tick();
		scrollToBottom();

		streamAbort?.abort();
		streamAbort = new AbortController();
		try {
			await sendMessageStream(
				sessionId,
				text,
				(chunk) => {
					statusText = '';
					messages[streamIdx] = { ...messages[streamIdx], content: messages[streamIdx].content + chunk };
					messages = messages;
					scrollToBottom();
				},
				(stats) => {
					lastStats = stats;
                    void refreshSessionInfo();
					statusText = '';
				},
				(err) => {
					statusText = '';
					messages[streamIdx] = { role: 'system', content: `Error: ${err}` };
					messages = messages;
				},
				updateProgress,
				streamAbort.signal,
                decision,
			);
		} catch (e) {
			if (isMounted && e?.name !== 'AbortError') {
				messages[streamIdx] = { role: 'system', content: `Error: ${e.message}` };
				messages = messages;
			}
		} finally {
			// Defensive: guarantee loading flag is cleared on every exit
			// path so the send button never gets stuck disabled. (#352, Pattern A)
			if (isMounted) { await refreshSessionInfo(); loading = false; }
		}

		if (!isMounted) return;
		finishTurn();
		await tick();
		scrollToBottom();
		inputEl?.focus();
	}

	onDestroy(() => {
		isMounted = false;
		streamAbort?.abort();
		streamAbort = null;
	});

	function handleKeydown(e) {
		if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
			e.preventDefault();
			handleSend();
		}
	}

	function scrollToBottom() {
		if (scrollContainer) {
			scrollContainer.scrollTop = scrollContainer.scrollHeight;
		}
	}

	/**
	 * Render markdown to sanitized HTML (DOMPurify-backed; #417).
	 * @param {string} text
	 * @returns {string}
	 */
	function renderMarkdown(text) {
		if (!text) return '';
		// Sanitized render — agent/LLM output is untrusted (#417).
		return renderMarkdownWithMath(text);
	}
</script>

<div class="flex h-full min-h-0 w-full flex-col bg-surface text-sm text-ink">
{#if responsePolicy?.fallback_applied}
    <div role="status" class="border-b border-warn/30 bg-warn-soft px-3 py-2 text-xs text-warn">
        {languageNames[responsePolicy.requested_language]} → {languageNames[responsePolicy.effective_language]}
        <span> · LAMB LEGATUS · {$_('aacSettings.policyLabel')}</span>
    </div>
{/if}
    <AacExecution {sessionId} {execution} language={responsePolicy?.effective_language || 'en'} busy={loading || historyLoading}
        refresh={async () => loadApproval(await getSession(sessionId))}
        restore={(id) => handleSend(null, `Prepare restoration of change ${id} using lamb change restore ${id}.`)} />

	<!-- Conversation title and, in advanced mode, the figures of the last turn -->
	<div class="flex items-center justify-between gap-3 border-b border-line px-3 py-1.5 text-xs text-muted">
		<span class="truncate" title={sessionTitle}>{sessionTitle}</span>
		{#if advancedMode && lastStats}
			<button
				type="button"
				onclick={() => showStats = !showStats}
				aria-expanded={showStats}
				class="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded font-mono tabular-nums hover:text-ink focus-visible:outline-2 focus-visible:outline-ai"
				title="Toggle tool details"
			>
				{lastStats.tool_calls || 0} tools, {Math.round(lastStats.total_tool_time_ms || 0)}ms
				<Icon name={showStats ? 'chevronUp' : 'chevronDown'} size={12} />
			</button>
		{/if}
	</div>

	{#if advancedMode && showStats && lastStats}
		<div class="flex flex-wrap gap-x-5 gap-y-1 border-b border-line px-3 py-2 font-mono text-xs text-muted tabular-nums">
			<span>Model: <strong class="font-semibold text-ink">{lastStats.model || '?'}</strong></span>
			<span>Tool calls: <strong class="font-semibold text-ink">{lastStats.tool_calls || 0}</strong></span>
			<span>Errors: <strong class="font-semibold text-ink">{lastStats.tool_errors || 0}</strong></span>
			<span>Tool time: <strong class="font-semibold text-ink">{Math.round(lastStats.total_tool_time_ms || 0)}ms</strong></span>
			<span>Turns: <strong class="font-semibold text-ink">{lastStats.turns || 0}</strong></span>
		</div>
	{/if}

	<!-- Messages -->
	<div bind:this={scrollContainer} class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-4">
		{#each messages as msg}
			{#if msg.role === 'user'}
				<div class="ml-8 max-w-full min-w-0 self-end rounded-xl rounded-br-sm bg-sunken px-3 py-2 whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">{msg.content}</div>
			{:else if msg.role === 'assistant'}
				{#if msg.content}
				<div class="aac-md mr-4 max-w-full min-w-0 self-start rounded-xl rounded-bl-sm bg-ai-soft px-3 py-2 leading-relaxed text-ink [overflow-wrap:anywhere]">
					{@html renderAssistantMessage(msg.content)}
				</div>
				{/if}
			{:else if msg.role === 'system'}
				<div class="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger [overflow-wrap:anywhere]">
					{msg.content}
				</div>
			{/if}
		{/each}

        {#if approval && !loading && !historyLoading}
        <section aria-label="Approval" class="flex flex-col gap-2 rounded-xl border border-ai/40 bg-surface p-3">
            {#if editingApproval}
                <p role="status" class="text-sm text-muted">{approval.edit_hint}</p>
            {/if}
            <div class="flex flex-wrap gap-2">
                <Button variant="ai" class="h-auto! min-h-9 whitespace-normal! focus-visible:outline-ai!" disabled={!!editingApproval} onclick={() => decideApproval('approve')}>{approval.approve_label}</Button>
                <Button class="h-auto! min-h-9 whitespace-normal! focus-visible:outline-ai!" onclick={() => decideApproval('edit')}>{approval.edit_label}</Button>
                <Button variant="ghost" class="h-auto! min-h-9 whitespace-normal! focus-visible:outline-ai!" onclick={() => decideApproval('reject')}>{approval.cancel_label}</Button>
            </div>
        </section>
        {/if}
        {#each charts as chart}
        <a class="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-ai underline [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ai" data-chart-link={chart.id} onclick={() => sidebarOpen.set(false)} href={`${base}/moodle?tab=charts&chart=${encodeURIComponent(chart.id)}`}><Icon name="chart" size={16} />{workspaceText($locale).open}: {chart.title}<Icon name="external" size={14} /></a>
        {/each}
        {#if canvasData}
        <button type="button" class="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 text-left hover:border-ai focus-visible:outline-2 focus-visible:outline-ai" onclick={expandCanvas}><strong class="min-w-0 font-semibold text-ink [overflow-wrap:anywhere]">{canvasData.title || 'Canvas'}</strong><span class="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-ai">Expand canvas<Icon name="chevronRight" size={14} /></span></button>
        {/if}
        {#if stopped}<p role="status" class="text-xs text-muted">Stopped receiving the response. An action may still finish on the server; check its result before retrying.</p>{/if}
		{#if loading && statusText}
			<div class="text-xs text-muted">
                <div class="flex items-center gap-2">
                    <Spinner size={12} class="text-ai" />
                    <span role="status" aria-live="polite">{statusText}</span>
                    <span aria-hidden="true" class="tabular-nums">{activitySeconds}s</span>
                </div>
                {#if lastActivity}<div class="mt-1 font-mono text-xs">{lastActivity}</div>{/if}
			</div>
		{:else if loading}
			<div class="text-ai"><Spinner size={14} /></div>
		{:else if doneText}
			<div class="text-xs text-muted">
				<span role="status" aria-live="polite" data-turn-status>{doneText}</span>
			</div>
		{/if}
	</div>

	<!-- Input -->
	<div class="flex items-end gap-2 border-t border-line px-3 py-2">
        <textarea
            bind:this={inputEl}
            bind:value={inputText}
            onkeydown={handleKeydown}
            disabled={loading || historyLoading}
            rows="3"
            aria-label="Message LAMB LEGATUS"
            title="Enter to send; Shift+Enter for a new line"
            placeholder={historyLoading ? 'Loading conversation...' : loading ? 'Waiting for LAMB LEGATUS...' : 'Type a message...'}
            class="max-h-[240px] min-h-[76px] min-w-0 flex-1 resize-y rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm text-ink placeholder:text-muted focus:border-ai focus:ring-1 focus:ring-ai disabled:bg-sunken disabled:text-muted"
        ></textarea>
        {#if loading}
        <Button onclick={stopResponse} class="focus-visible:outline-ai!" aria-label="Stop response"><Icon name="stop" size={14} />Stop</Button>
        {:else}
		<Button variant="ai" class="focus-visible:outline-ai!" onclick={handleSend} disabled={loading || historyLoading || !inputText.trim()}><Icon name="send" size={14} />Send</Button>
        {/if}
	</div>
{#if canvasData}
<Dialog open={canvasOpen} title={canvasData.title || 'Canvas'} size="xl" id="aac-canvas" onclose={() => canvasOpen = false}>
    <p class="mb-3 text-xs text-muted">Agent canvas</p>
    <div class="aac-md [overflow-wrap:anywhere]">{@html renderMarkdown(canvasData.content)}</div>
    {#snippet footer()}
        {#if loading}<Button onclick={stopResponse}>Stop response</Button>{/if}
        <Button onclick={() => canvasOpen = false} data-canvas-back>Back to conversation</Button>
    {/snippet}
</Dialog>
{/if}
</div>

<style>
	/* Markdown inside a LEGATUS message or canvas */
	:global(.aac-md > :first-child) { margin-top: 0; }
	:global(.aac-md > :last-child) { margin-bottom: 0; }
	:global(.aac-md table) {
		border-collapse: collapse;
		font-size: 0.8rem;
		margin: 0.5rem 0;
		width: 100%;
	}
	:global(.aac-md th),
	:global(.aac-md td) {
		border: 1px solid color-mix(in srgb, var(--color-ink) 18%, transparent);
		padding: 0.25rem 0.5rem;
		text-align: left;
	}
	:global(.aac-md th) {
		font-weight: 600;
	}
	:global(.aac-md ul) {
		padding-left: 1.25rem;
		margin: 0.25rem 0;
		list-style: disc;
	}
	:global(.aac-md ol) {
		padding-left: 1.5rem;
		margin: 0.25rem 0;
		list-style: decimal;
	}
	:global(.aac-md li) {
		margin: 0.1rem 0;
		display: list-item;
	}
	:global(.aac-md p) {
		margin: 0.4rem 0;
	}
	:global(.aac-md h1),
	:global(.aac-md h2),
	:global(.aac-md h3) {
		font-weight: 700;
		margin: 0.6rem 0 0.25rem;
	}
	:global(.aac-md h1) { font-size: 1.05rem; }
	:global(.aac-md h2) { font-size: 1rem; }
	:global(.aac-md h3) { font-size: 0.9rem; }
	:global(.aac-md a) {
		color: var(--color-ai);
		text-decoration: underline;
	}
	:global(.aac-md code) {
		font-family: ui-monospace, monospace;
		font-size: 0.8rem;
		padding: 0.1rem 0.3rem;
		border-radius: 0.2rem;
		background: color-mix(in srgb, var(--color-ink) 8%, transparent);
	}
	:global(.aac-md pre) {
		font-family: ui-monospace, monospace;
		font-size: 0.8rem;
		padding: 0.5rem;
		border-radius: 0.375rem;
		background: color-mix(in srgb, var(--color-ink) 8%, transparent);
		overflow-x: auto;
		margin: 0.4rem 0;
	}
	:global(.aac-md pre code) {
		padding: 0;
		background: none;
	}
	:global(.aac-md strong) {
		font-weight: 600;
	}
	:global(.aac-md hr) {
		border: none;
		border-top: 1px solid color-mix(in srgb, var(--color-ink) 18%, transparent);
		margin: 0.5rem 0;
	}
</style>
