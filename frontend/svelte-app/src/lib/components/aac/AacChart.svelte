<script>
    import { locale } from 'svelte-i18n';
    import { apiFetch, apiJson } from '$lib/services/apiClient';
    import { chartText, chartReason } from '$lib/utils/aacChartText';
    import { workspaceText } from '$lib/utils/moodleChartWorkspaceText';
    import { Alert, Button, Icon, Spinner } from '$lib/ui';
    let { chartId } = $props();
    let data = $state(null), imageUrl = $state(''), error = $state(false), imageError = $state(false);
    let attempt = $state(0);
    const text = $derived(chartText(data?.language || $locale));
    const supported = $derived(data?.rows.filter(row => row.status === 'ok') || []);
    const maxParticipants = $derived(Math.max(1, ...supported.map(row => row.participants)));
    function dateLabel(value) { return new Intl.DateTimeFormat(data.language, {dateStyle:'medium', timeStyle:'short', timeZone:data.timezone}).format(new Date(value)); }
    const statusIndex = {open:6, deadline_passed:7, not_open:8, no_deadline:9};
    $effect(() => {
        const id = chartId;
        void attempt;
        const controller = new AbortController();
        let url = '', alive = true;
        data = null; imageUrl = ''; error = false; imageError = false;
        (async () => {
            try {
                const snapshot = await apiJson(`/moodle/charts/${encodeURIComponent(id)}`, {signal:controller.signal});
                if (!alive) return;
                data = snapshot;
                if (!snapshot.rows.some(row => row.status === 'ok')) return;
                try {
                    const response = await apiFetch(`/moodle/charts/${encodeURIComponent(id)}/image.svg`, {signal:controller.signal});
                    if (!response.ok) throw Error('Image unavailable');
                    const blob = await response.blob();
                    if (!alive) return;
                    url = URL.createObjectURL(blob); imageUrl = url;
                } catch (e) { if (alive && e.name !== 'AbortError') imageError = true; }
            } catch (e) { if (alive && e.name !== 'AbortError') error = true; }
        })();
        return () => { alive = false; controller.abort(); if(url) URL.revokeObjectURL(url); };
    });
</script>

<div class="flex min-w-0 flex-col gap-3 p-5 text-sm text-ink [overflow-wrap:anywhere] max-sm:p-3" data-chart-id={chartId}>
{#if error}
    <Alert tone="danger">
        {text.error}
        {#snippet actions()}<Button size="sm" onclick={() => attempt++}>{text.retry}</Button>{/snippet}
    </Alert>
{:else if data}
    <div>
        <h3 class="text-base font-bold text-ink">{data.course_name}</h3>
        <p class="text-xs text-muted tabular-nums">{dateLabel(data.as_of)} · {data.timezone}</p>
    </div>
    <p class="tabular-nums {data.coverage.complete ? 'text-muted' : 'rounded-lg border border-warn/30 bg-warn-soft px-3 py-2 text-warn'}" data-chart-coverage>
        {data.coverage.assignments_read} / {data.coverage.assignments_found} {text.read}.
        {#if !data.coverage.complete}<strong class="font-semibold">{text.partial}.</strong>{/if}
        {#if data.coverage.omitted_by_limit} {text.omitted}: {data.coverage.omitted_by_limit}.{/if}
    </p>
    {#if !data.rows.length}<p role="status" class="text-muted">{text.empty}</p>
    {:else if !supported.length}<p role="status" class="text-muted">{text.unavailable}</p>{/if}
    {#if imageUrl}<div class="my-2 max-sm:hidden"><img class="block h-auto w-full" src={imageUrl} alt={data.title + '. ' + data.caption} /></div>{/if}
    {#if imageError}
        <div class="flex flex-wrap items-center gap-3">
            <p role="status" class="text-muted">{text.imageError}</p>
            <Button size="sm" onclick={() => attempt++}>{text.retry}</Button>
        </div>
    {/if}
    <ul class="flex flex-col gap-4 sm:hidden" aria-label={data.title}>
        {#each supported as row}
            <li class="flex flex-col gap-1">
                <strong class="font-semibold">{row.name}</strong>
                <div class="flex h-4 overflow-hidden rounded-sm bg-sunken" aria-hidden="true">
                    <span class="bg-accent" style:width={`${100 * row.submitted / maxParticipants}%`}></span>
                    <span class="bg-muted/40" style:width={`${100 * row.outstanding / maxParticipants}%`}></span>
                </div>
                <p class="tabular-nums">{text.submitted}: {row.submitted} · {text.outstanding}: {row.outstanding}</p>
                <p class="text-xs text-muted">{data.labels[statusIndex[row.deadline_status]]}{row.deadline ? ': ' + dateLabel(row.deadline) : ''}</p>
            </li>
        {/each}
    </ul>
    <p class="text-xs text-muted">{workspaceText(data.language).caption}<br /><span>{text.extensions}</span></p>
    {#if data.deadline_provenance_caption}<p class="text-xs text-muted" data-deadline-provenance>{data.deadline_provenance_caption}</p>{/if}
    {#if data.rows.length}
    <p class="text-xs text-muted">{text.table}</p>
    <!-- Keyboard focus lets users scroll the exact-values table with arrow keys. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="max-w-full overflow-x-auto rounded-lg border border-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" tabindex="0" role="region" aria-label={text.table}>
    <!-- On phones the list above already gives the counts, so the table keeps the deadline columns. -->
    <table class="w-full text-left text-sm [overflow-wrap:normal]">
        <caption class="px-3 py-2 text-left text-sm font-semibold text-ink">{data.title} · {data.course_name}</caption>
        <thead><tr>{#each [3, 1, 2, 4, 5] as index}<th scope="col" class="border-t border-line px-3 py-2 text-xs font-semibold text-muted {index === 1 || index === 2 ? 'max-sm:hidden' : ''}">{data.labels[index]}</th>{/each}</tr></thead>
        <tbody>{#each data.rows as row}
            <tr class="border-t border-line"><th scope="row" class="px-3 py-2 font-medium text-ink">{row.name}</th><td class="px-3 py-2 tabular-nums max-sm:hidden">{row.submitted ?? '–'}</td><td class="px-3 py-2 tabular-nums max-sm:hidden">{row.outstanding ?? '–'}</td>
                <td class="px-3 py-2 tabular-nums">{row.status !== 'ok' ? data.labels[10] : row.deadline ? dateLabel(row.deadline) : data.labels[9]}</td>
                <td class="px-3 py-2">{row.status === 'ok' ? data.labels[statusIndex[row.deadline_status]] : data.labels[10] + ': ' + chartReason(row, data.language)}</td></tr>
        {/each}</tbody>
    </table>
    </div>
    {/if}
    {#if imageUrl}<div><Button href={imageUrl} download={`lamb-submissions-${chartId}.svg`}><Icon name="download" size={16} />{text.download}</Button></div>{/if}
{:else}<p role="status" class="flex items-center gap-2 text-muted"><Spinner />{text.loading}</p>{/if}
</div>
