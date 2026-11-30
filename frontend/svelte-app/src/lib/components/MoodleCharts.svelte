<script>
    import { onMount } from 'svelte';
    import { base } from '$app/paths';
    import { locale } from '$lib/i18n';
    import { apiJson } from '$lib/services/apiClient';
    import { createSession } from '$lib/services/aacService';
    import { showSession, sidebarBusy } from '$lib/stores/aacStore.svelte';
    import { workspaceText } from '$lib/utils/moodleChartWorkspaceText';
    import { chartText } from '$lib/utils/aacChartText';
    import AacChart from './aac/AacChart.svelte';
    import { Alert, Button, Icon, Spinner } from '$lib/ui';
    let { chartId = null } = $props();
    let charts = $state([]), next = $state(null), loading = $state(true), error = $state(''), opening = $state(false);
    const text = $derived(workspaceText($locale));
    const groups = $derived([...new Set(charts.map(c => c.course_id))].map(id => ({
        id, name:charts.find(c => c.course_id === id).course_name, items:charts.filter(c => c.course_id === id)
    })));
    let requestId = 0;
    async function load(append = false) {
        const id = ++requestId;
        loading = true; error = '';
        if (!append) { charts = []; next = null; }
        try {
            const result = await apiJson(`/moodle/charts?offset=${append ? next : 0}`);
            if (id !== requestId) return;
            charts = [...(append ? charts : []), ...result.items].filter((c,i,a) => a.findIndex(x => x.chart_id === c.chart_id) === i);
            next = result.next_offset;
        } catch (_) { if (id === requestId) error = chartText($locale).error; }
        finally { if (id === requestId) loading = false; }
    }
    onMount(() => {
        load();
        const changed = () => load();
        window.addEventListener('moodle-charts-changed', changed);
        return () => { requestId++; window.removeEventListener('moodle-charts-changed', changed); };
    });
    function date(item) { return new Intl.DateTimeFormat($locale || 'en', {dateStyle:'medium',timeStyle:'short',timeZone:item.timezone}).format(new Date(item.as_of)); }
    async function ask() {
        if ($sidebarBusy || opening) return;
        opening = true; error = '';
        try {
            const session = await createSession({skill:'moodle-triage', chartId});
            showSession(session.id, session.title);
        } catch (_) { error = chartText($locale).error; }
        finally { opening = false; }
    }
</script>

<!-- List and chart side by side only from xl: below that the chart's exact-values table needs the whole width. -->
<div class="grid grid-cols-1 items-start gap-5 xl:grid-cols-[16rem_minmax(0,1fr)]" data-chart-workspace>
    {#if error}<Alert tone="danger" class="xl:col-span-2">{error}</Alert>{/if}
    <aside class="flex min-w-0 flex-col gap-3 xl:max-h-[75dvh] xl:overflow-y-auto {chartId ? 'max-xl:hidden' : ''}" aria-label={text.list}>
        <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm font-bold text-ink">{text.list}</h2>
            <Button size="sm" variant="ghost" disabled={loading} onclick={() => load()}><Icon name="refresh" size={14} />{text.reload}</Button>
        </div>
        {#each groups as group}
            <section class="flex flex-col gap-1">
                <h3 class="px-2.5 text-xs font-semibold text-muted [overflow-wrap:anywhere]">{group.name}</h3>
                <ul class="flex flex-col gap-0.5">
                    {#each group.items as chart}
                        <li><a href={`${base}/moodle?tab=charts&chart=${encodeURIComponent(chart.chart_id)}`}
                            aria-current={chartId === chart.chart_id ? 'page' : undefined} data-saved-chart={chart.chart_id}
                            class="flex flex-col gap-0.5 rounded-md px-2.5 py-1.5 text-sm font-medium [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-accent {chartId === chart.chart_id ? 'bg-sunken font-semibold text-ink' : 'text-ink hover:bg-sunken'}">
                            <span>{chart.title}</span><time class="text-xs font-normal text-muted" datetime={chart.as_of}>{date(chart)} · {chart.timezone}</time>
                        </a></li>
                    {/each}
                </ul>
            </section>
        {/each}
        {#if loading}<p role="status" class="flex items-center gap-2 px-2.5 text-sm text-muted"><Spinner />{chartText($locale).loading}</p>{/if}
        {#if !loading && !error && !charts.length}<p class="px-2.5 text-sm text-muted">{text.empty}</p>{/if}
        {#if next !== null}<div><Button size="sm" disabled={loading} onclick={() => load(true)}>{text.more}</Button></div>{/if}
    </aside>
    <section class="flex min-w-0 flex-col gap-3 {chartId ? '' : 'max-xl:hidden'}" aria-label={text.charts}>
        {#if chartId}
            <div class="flex flex-wrap items-center justify-between gap-3">
                <a class="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline xl:hidden" href={`${base}/moodle?tab=charts`}><Icon name="arrowLeft" size={14} />{text.back}</a>
                <Button variant="ai" class="ml-auto focus-visible:outline-ai!" data-ask-chart disabled={opening || $sidebarBusy} onclick={ask}><Icon name="spark" size={16} />{text.ask}</Button>
            </div>
            {#if $sidebarBusy}<p role="status" class="text-sm text-muted">{text.busy}</p>{/if}
            <p class="text-sm text-muted">{text.snapshot}</p>
            <div class="rounded-xl border border-line bg-surface">{#key chartId}<AacChart {chartId} />{/key}</div>
        {:else}
            <div class="rounded-xl border border-line bg-surface px-6 py-10 text-center"><h2 class="text-sm font-semibold text-ink">{text.select}</h2></div>
        {/if}
    </section>
</div>
