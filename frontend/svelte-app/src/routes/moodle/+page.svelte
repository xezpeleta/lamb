<script>
    import { page } from '$app/stores';
    import { base } from '$app/paths';
    import { goto } from '$app/navigation';
    import MoodleEvidence from '$lib/components/MoodleEvidence.svelte';
    import MoodleCharts from '$lib/components/MoodleCharts.svelte';
    import { workspaceText } from '$lib/utils/moodleChartWorkspaceText';
    import { moodleConnectionText } from '$lib/utils/moodleConnectionText';
    import MoodleConnection from '$lib/components/MoodleConnection.svelte';
    import { locale } from '$lib/i18n';
    import { PageHeader, Tabs } from '$lib/ui';
    const workspaceLabels = $derived(workspaceText($locale));
    const connectionLabels = $derived(moodleConnectionText($locale));
    const chartsTab = $derived($page.url.searchParams.get('tab') === 'charts' || !!$page.url.searchParams.get('chart'));
    /** @param {string} id */
    function openTab(id) { goto(id === 'charts' ? `${base}/moodle?tab=charts` : `${base}/moodle`); }
</script>
<svelte:head><title>Moodle | LAMB</title></svelte:head>
<div class="mx-auto flex w-full max-w-6xl flex-col gap-5">
    {#if $page.url.searchParams.get('result')}
        <MoodleEvidence resultId={$page.url.searchParams.get('result')} />
    {:else}
        <PageHeader title={connectionLabels.title} />
        <Tabs
            label="Moodle"
            tabs={[{ id: 'connection', label: workspaceLabels.connection }, { id: 'charts', label: workspaceLabels.charts }]}
            value={chartsTab ? 'charts' : 'connection'}
            onchange={openTab}
        />
        {#if chartsTab}
            <MoodleCharts chartId={$page.url.searchParams.get('chart')} />
        {:else}
            <MoodleConnection />
        {/if}
    {/if}
</div>
