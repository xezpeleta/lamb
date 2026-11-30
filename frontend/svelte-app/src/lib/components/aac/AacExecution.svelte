<script>
    import { analysisText } from '$lib/utils/activityAnalysisText';
    import { apiJson } from '$lib/services/apiClient';
    import { openSavedResult, openTaskResult } from '$lib/services/frontendManage';
    import { executionText } from '$lib/utils/aacExecutionText';
    import { Button } from '$lib/ui';
    /** @type {{sessionId:string, execution?:any, language?:string, busy?:boolean, refresh?:()=>Promise<void>, restore?:(id:string)=>void}} */
    let { sessionId, execution = null, language = 'en', busy = false, refresh = async () => {}, restore = () => {} } = $props();
    let error = $state('');
    /** @type {any[]|null} */
    let changes = $state(null);
    /** @type {any} */
    let selected = $state(null);
    let saving = $state(false);
    const labels = $derived(executionText(language));
    const report = $derived(execution?.reports?.findLast(/** @param {any} r */ r => r.task_id === execution.task_id || !r.task_id));
    const resultTitle = $derived(report?.title || execution?.result?.title || '');
    /** @param {{mode?:string,new_task?:boolean}} body */
    async function setting(body) {
        saving = true; error = '';
        try { await apiJson(`/aac/sessions/${sessionId}/execution`, {method: 'PUT', body: JSON.stringify(body)}); await refresh(); }
        catch (e) { error = e instanceof Error ? e.message : String(e); }
        finally { saving = false; }
    }
    async function show() {
        error = '';
        const result = report ? await openSavedResult(sessionId, report.id) : await openTaskResult(execution.result.destination);
        if (result.status !== 'opened') error = result.reason || 'Unable to open the result';
    }
    async function history() {
        error = '';
        if (changes) { changes = null; selected = null; return; }
        try { changes = await apiJson(`/aac/sessions/${sessionId}/changes`); }
        catch (e) { error = e instanceof Error ? e.message : String(e); }
    }
</script>

{#if execution}
<section class="flex flex-col gap-2 border-b border-line px-3 py-2 font-mono text-xs text-muted" aria-label={labels.execution}>
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <label class="flex items-center gap-1.5">{labels.mode}
            <select class="rounded-md border border-line bg-surface py-0.5 pr-7 pl-2 font-mono text-xs text-ink focus:border-ai focus:ring-1 focus:ring-ai disabled:opacity-50" value={execution.mode} disabled={busy || saving} onchange={(e) => setting({mode: e.currentTarget.value})}>
                <option value="auto">{labels.auto}</option><option value="guided">{labels.guided}</option>
            </select>
        </label>
        <span class="tabular-nums">{labels.calls}: {execution.calls}/{execution.call_limit} · {labels.tools}: {execution.tools}</span>
        <span class="ml-auto flex flex-wrap items-center gap-1">
            <Button size="sm" variant="ghost" class="font-sans text-muted focus-visible:outline-ai!" disabled={busy || saving} onclick={() => setting({new_task: true})}>{labels.newTask}</Button>
            {#if execution.changes}<Button size="sm" variant="ghost" class="font-sans text-muted focus-visible:outline-ai!" disabled={busy} aria-expanded={!!changes} onclick={history}>{labels.changes}</Button>{/if}
        </span>
    </div>
    {#if execution.plan && execution.status !== 'completed'}
        <details open>
            <summary class="cursor-pointer font-sans font-semibold text-ink">{execution.plan.title}</summary>
            <ol class="mt-1 flex max-h-32 list-decimal flex-col gap-0.5 overflow-y-auto pl-5">{#each execution.steps || [] as step}<li><span class="text-ink">{step.title}</span> <span class="ml-1">{labels[step.status] || step.status}</span></li>{/each}</ol>
        </details>
    {/if}
    {#if (report || execution.result) && execution.status === 'completed'}
        <div class="flex flex-wrap items-center gap-2 font-sans"><strong class="min-w-0 font-semibold text-ink [overflow-wrap:anywhere]">{resultTitle}</strong> <Button size="sm" variant="ai" class="focus-visible:outline-ai!" onclick={show}>{report?.destination?.tab === 'analysis' ? analysisText(language).showReport : labels.showMe}</Button></div>
    {/if}
    {#if changes}
        <div class="flex max-h-72 flex-col gap-1 overflow-y-auto border-t border-line pt-2">
            {#each changes as change}
                <button type="button" aria-expanded={selected?.id === change.id} class="cursor-pointer rounded-md px-2 py-1 text-left hover:bg-sunken focus-visible:outline-2 focus-visible:outline-ai {selected?.id === change.id ? 'bg-sunken text-ink' : ''}" onclick={() => selected = selected?.id === change.id ? null : change}>{change.action} · {labels[change.status] || change.status}</button>
            {/each}
            {#if selected}
                <p class="mt-1 font-sans font-semibold text-ink">{labels.previous}</p><pre class="rounded-md bg-sunken p-2 whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">{JSON.stringify(selected.before?.fields || selected.before, null, 2)}</pre>
                <p class="mt-1 font-sans font-semibold text-ink">{labels.current}</p><pre class="rounded-md bg-sunken p-2 whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">{JSON.stringify(selected.after?.fields || selected.after, null, 2)}</pre>
                {#if selected.restorable}<div><Button size="sm" class="font-sans focus-visible:outline-ai!" disabled={busy} onclick={() => restore(selected.id)}>{labels.restore}</Button></div>{/if}
            {/if}
        </div>
    {/if}
    {#if error}<p role="alert" class="font-sans text-danger">{error}</p>{/if}
</section>
{/if}
