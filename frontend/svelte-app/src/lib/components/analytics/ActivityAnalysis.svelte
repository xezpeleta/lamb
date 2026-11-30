<script>
    import DOMPurify from 'dompurify';
    import { locale } from 'svelte-i18n';
    import { apiJson } from '$lib/services/apiClient';
    import { getChatDetail } from '$lib/services/analyticsService';
    import { renderMarkdownWithMath } from '$lib/utils/renderMarkdown.js';
    import { analysisText } from '$lib/utils/activityAnalysisText';
    import AacSkillButton from '$lib/components/aac/AacSkillButton.svelte';
    import { Alert, Button, Card, Icon, Spinner } from '$lib/ui';

    /** @type {{assistantId: number, reportId?: string}} */
    let { assistantId, reportId = '' } = $props();
    const labels = $derived(analysisText($locale));
    /** @type {any[]} */ let reports = $state([]);
    /** @type {any} */ let selected = $state(null);
    /** @type {any} */ let evidence = $state(null);
    let loading = $state(false);
    let error = $state('');
    let request = 0;
    let evidenceRequest = 0;
    const endpoint = $derived(`/analytics/assistant/${assistantId}/analysis-reports`);
    /** @param {number} value */
    function date(value) { return new Date(value * 1000).toLocaleString($locale || 'en'); }
    /** @param {any} value */
    function range(value) { return value?.start || value?.end ? `${value.start || '…'} → ${value.end || '…'}` : labels.allDates; }
    async function refresh() {
        const ticket = ++request;
        loading = true; error = ''; selected = null; evidence = null; ++evidenceRequest;
        try {
            const items = await apiJson(endpoint);
            if (ticket !== request) return;
            reports = items;
            const id = reportId || items[0]?.id;
            if (id) await select(id);
        } catch (e) { if (ticket === request) error = e instanceof Error ? e.message : String(e); }
        finally { if (ticket === request) loading = false; }
    }
    /** @param {string} id */
    async function select(id) {
        const ticket = ++request;
        error = ''; selected = null; evidence = null; ++evidenceRequest; loading = true;
        try {
            const item = await apiJson(`${endpoint}/${encodeURIComponent(id)}`);
            if (ticket === request) selected = item;
        } catch (e) { if (ticket === request) error = e instanceof Error ? e.message : String(e); }
        finally { if (ticket === request) loading = false; }
    }
    /** @param {string} id */
    async function openEvidence(id) {
        const ticket = ++evidenceRequest;
        evidence = null; error = '';
        try {
            const item = await getChatDetail(assistantId, id);
            if (ticket === evidenceRequest) evidence = item;
        } catch (e) { if (ticket === evidenceRequest) error = e instanceof Error ? e.message : String(e); }
    }
    /** @param {string} text */
    function render(text) { return DOMPurify.sanitize(renderMarkdownWithMath(text), {FORBID_TAGS: ['img', 'iframe', 'video', 'audio', 'source']}); }
    $effect(() => { assistantId; reportId; refresh(); });
</script>

<section class="flex flex-col gap-5" aria-label={labels.title}>
    <div class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <p class="max-w-prose text-sm text-muted">{labels.nudge}</p>
        <div class="flex flex-wrap items-start gap-2">
            <AacSkillButton skill="inspect-activity" {assistantId} label={labels.newAnalysis} context={{analysis_scope: 'propose'}} />
            <AacSkillButton skill="inspect-activity" {assistantId} label={labels.fullAudit} context={{analysis_scope: 'full'}} />
            <Button onclick={refresh} disabled={loading}><Icon name="refresh" size={15} />{labels.refresh}</Button>
        </div>
    </div>
    {#if error}<Alert tone="danger">{error}</Alert>{/if}
    {#if loading}<p class="flex items-center gap-2 text-sm text-muted" role="status"><Spinner />{labels.loading}</p>{/if}

    <div class="grid items-start gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <nav aria-label={labels.title} class="max-h-56 overflow-y-auto rounded-xl border border-line bg-surface lg:max-h-[65vh]">
            {#each reports as report}
                <button
                    type="button"
                    aria-current={selected?.id === report.id ? 'true' : undefined}
                    class="flex w-full cursor-pointer flex-col gap-0.5 border-b border-line px-4 py-2.5 text-left break-words last:border-b-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent {selected?.id === report.id ? 'bg-accent-soft' : 'hover:bg-canvas'}"
                    onclick={() => select(report.id)}
                >
                    <strong class="text-sm font-semibold text-ink">{report.title}</strong>
                    <time class="text-xs text-muted tabular-nums">{date(report.created_at)}</time>
                    <small class="text-xs text-muted">{range(report.period)}</small>
                </button>
            {:else}
                <p class="px-4 py-6 text-center text-sm text-muted">{labels.empty}</p>
            {/each}
        </nav>

        {#if selected}
            <article class="flex min-w-0 flex-col gap-5 break-words">
                <Card>
                    <div class="flex flex-col gap-2">
                        <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                            <h3 class="text-base font-bold text-ink">{selected.title}</h3>
                            <time class="text-xs text-muted tabular-nums">{date(selected.created_at)}</time>
                        </div>
                        <p class="text-sm text-muted"><strong class="font-semibold text-ink">{labels.period}:</strong> {range(selected.period)}</p>
                        <p class="text-sm text-muted">{selected.dimensions.map(/** @param {string} d */ d => labels[d] || d).join(' · ')}</p>
                        <details class="text-sm">
                            <summary class="cursor-pointer font-semibold text-accent">{labels.scenario}: {selected.scenario?.title || labels.general}</summary>
                            {#if selected.scenario}
                                <p class="mt-2 rounded-lg bg-canvas px-3 py-2 whitespace-pre-wrap text-ink">{selected.scenario.content}</p>
                                <small class="mt-1 block text-xs text-muted">Revision {selected.scenario.revision}</small>
                            {/if}
                        </details>
                    </div>
                </Card>

                <Card title={labels.coverage}>
                    <div class="flex flex-col gap-1.5 text-sm text-muted">
                        <p class="tabular-nums">{labels.total}: {selected.coverage.total_conversations} · {labels.provided}: {selected.coverage.provided_conversations} · {labels.reviewed}: {selected.reviewed_chat_ids.length}</p>
                        <p class="font-semibold {selected.coverage.exhaustive ? 'text-ink' : 'text-warn'}">{selected.coverage.exhaustive ? labels.exhaustive : labels.sample}</p>
                        {#if selected.coverage.failed_chat_ids?.length}<p class="tabular-nums">{labels.missingChats}: {selected.coverage.failed_chat_ids.length}</p>{/if}
                        {#if selected.coverage.truncated_chat_ids?.length}<p class="tabular-nums">{labels.truncatedChats}: {selected.coverage.truncated_chat_ids.length}</p>{/if}
                        <p>{Object.entries(selected.coverage.source_status || {}).map(([source, status]) => `${labels[source] || source}: ${labels[String(status)] || status}`).join(' · ')}</p>
                        <p>{Object.entries(selected.coverage.provided_by_source).map(([source, count]) => `${labels[source] || source}: ${count}`).join(' · ')}</p>
                    </div>
                    <table class="mt-3 w-full border-t border-line text-left text-sm">
                        <thead><tr><th></th><th class="py-2 text-right text-xs font-semibold text-muted">{labels.median}</th></tr></thead>
                        <tbody>
                            {#each [['messages_per_conversation', labels.messages], ['user_prompt_characters', labels.userLength], ['assistant_response_characters', labels.responseLength]] as [key, label]}
                                <tr class="border-t border-line"><td class="py-1.5 text-muted">{label}</td><td class="py-1.5 text-right font-semibold text-ink tabular-nums">{selected.metrics[key].median ?? '…'}</td></tr>
                            {/each}
                        </tbody>
                    </table>
                </Card>

                <Card>
                    <div class="prose prose-sm max-w-none">{@html render(selected.content)}</div>
                    <details class="mt-4 border-t border-line pt-3 text-sm">
                        <summary class="cursor-pointer font-semibold text-muted">{labels.limitations}</summary>
                        <ul class="mt-2 list-disc pl-5 text-muted">{#each selected.limitations as limitation}<li>{limitation}</li>{/each}</ul>
                    </details>
                </Card>

                <Card title={labels.evidence}>
                    <div class="flex flex-wrap gap-2">{#each selected.evidence as ref}<Button size="sm" onclick={() => openEvidence(ref.chat_id)}>{ref.label}</Button>{/each}</div>
                    {#if evidence}
                        <section class="mt-4 flex flex-col gap-3 border-t border-line pt-3">
                            <Button size="sm" class="self-end" onclick={() => { evidence = null; ++evidenceRequest; }}>{labels.close}</Button>
                            {#each evidence.messages as message}
                                <div class="flex {message.role === 'user' ? 'justify-end' : 'justify-start'}">
                                    <div class="max-w-[85%] min-w-0 rounded-xl px-3.5 py-2 {message.role === 'user' ? 'bg-accent text-accent-ink' : 'bg-sunken text-ink'}">
                                        <strong class="block text-xs font-semibold opacity-75">{message.role}</strong>
                                        <div class="prose prose-sm max-w-none {message.role === 'user' ? 'prose-invert' : ''}">{@html render(message.content)}</div>
                                    </div>
                                </div>
                            {/each}
                        </section>
                    {/if}
                </Card>
            </article>
        {/if}
    </div>
</section>
