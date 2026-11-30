<script>
    import { page } from '$app/stores';
    import { locale, _ } from 'svelte-i18n';
    import { apiJson } from '$lib/services/apiClient';
    import { renderMarkdownWithMath } from '$lib/utils/renderMarkdown';
    import { openReportTests } from '$lib/services/frontendManage';
    import { executionText } from '$lib/utils/aacExecutionText';
    import { base } from '$app/paths';
    import { Alert, Button, PageHeader, Spinner } from '$lib/ui';
    /** @type {any} */
    let report = $state(null);
    let error = $state('');
    const labels = $derived(executionText($locale));
    $effect(() => {
        const session = $page.params.session, id = $page.params.report;
        let cancelled = false;
        apiJson(`/aac/sessions/${session}/reports/${id}`).then(value => { if (!cancelled) report = value; })
            .catch(e => { if (!cancelled) error = e.message; });
        return () => { cancelled = true; };
    });
    async function tests() {
        const result = await openReportTests(report);
        if (result.status !== 'opened') error = result.reason || 'Unable to open test results';
    }
</script>

<div class="mx-auto flex w-full max-w-6xl flex-col gap-5" data-aac-resource="legatus-report" data-aac-id={$page.params.report} data-aac-tab="view">
    <PageHeader
        title={report?.title || 'LAMB LEGATUS'}
        description={report ? `${labels.calls}: ${report.calls} · ${labels.tools}: ${report.tools}` : ''}
        crumbs={[
            { label: $_('agent.history.title', { default: 'LAMB LEGATUS sessions' }), href: `${base}/agent/history` },
            { label: $_('agent.history.session', { default: 'Session' }), href: `${base}/agent/history/${$page.params.session}` }
        ]}
    >
        {#snippet actions()}
            {#if report}<Button onclick={tests}>{labels.testResults}</Button>{/if}
        {/snippet}
    </PageHeader>
    {#if error}<Alert tone="danger">{error}</Alert>{/if}
    {#if report}
        <article class="prose prose-sm max-w-3xl rounded-xl border border-line bg-surface px-5 py-4 text-ink">{@html renderMarkdownWithMath(report.content)}</article>
    {:else if !error}
        <p class="flex items-center justify-center gap-2 py-6 text-sm text-muted" role="status"><Spinner />{$_('common.loading', { default: 'Loading...' })}</p>
    {/if}
</div>
