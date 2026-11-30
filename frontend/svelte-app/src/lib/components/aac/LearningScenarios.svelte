<script>
    import { beforeNavigate } from '$app/navigation';
    import { onMount, onDestroy } from 'svelte';
    import { _, locale } from '$lib/i18n';
    import { scenarioText } from '$lib/utils/learningScenarioText';
    import { listScenarios, getScenario, createScenario, updateScenario, removeScenario, duplicateScenario, defaultScenario, selectedScenario } from '$lib/services/learningScenarios';
    import { createSession } from '$lib/services/aacService';
    import { showSession, sidebarBusy, activeTabId, frontendDestination } from '$lib/stores/aacStore.svelte';
    import { clearWorkspaceDirty, markWorkspaceDirty } from '$lib/services/frontendManage';
    import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
    import { Alert, Badge, Button, Card, EmptyState, Field, Icon, Menu, PageHeader, inputClass } from '$lib/ui';
    import { formatDateHuman } from '$lib/utils/dateHelpers';
    let { initialId = '', initialTab = 'view', onclose = null, onchange = () => {} } = $props();
    let t = $derived(scenarioText($locale));
    let data = $state({scenarios:[], default_id:null});
    let item = $state(null); let editing = $state(false); let busy = $state(false); let error = $state(''); let form = $state();
    let remoteChanged = $state(false);
    let confirmingRemove = $state(false);
    /** The scenario the confirmation is about: the open one, or a row of the list. */
    let removing = $state(/** @type {any} */ (null));
    function askRemove(scenario) { removing=scenario; confirmingRemove=true; }
    function remove() { confirmingRemove=false; const target=removing || item; removing=null; return action(async()=>{await removeScenario(target); if(!item || item.id===target.id) { item=null; loadedId=''; editing=false; } await load();}); }
    // Opened from the list, a scenario goes straight to its editor and comes back to the list.
    let fromList = false;
    function editFromList(id) { return open(id, true).then(()=>{ fromList=true; }); }
    function toList() { fromList=false; editing=false; item=null; loadedId=''; }
    /** @param {any} scenario */
    function rowActions(scenario) {
        return [
            { id: 'edit', label: t.edit },
            { id: 'duplicate', label: t.duplicate },
            { id: 'default', label: data.default_id===scenario.id ? t.clearDefault : t.setDefault },
            { id: 'remove', label: t.remove, danger: true, separatorBefore: true }
        ];
    }
    /** @param {any} scenario @param {string} id */
    function runRowAction(scenario, id) {
        if (id==='edit') editFromList(scenario.id);
        else if (id==='duplicate') action(async()=>{ await duplicateScenario(scenario.id, `${scenario.title.slice(0,180)} (${t.copy})`); await load(); });
        else if (id==='default') action(async()=>{ await defaultScenario(data.default_id===scenario.id ? null : scenario.id); await load(); });
        else if (id==='remove') askRemove(scenario);
    }
    /** @param {string} iso */
    const updated = (iso) => (iso ? formatDateHuman(Date.parse(iso)/1000, $locale) : '');
    function cancelEdit() { if(discard()) { item=JSON.parse(original); editing=false; clearDraft(); if(!item.id || fromList) toList(); } }
    let original = ''; let loadedId = $state('');
    function clearDraft() { if(form) clearWorkspaceDirty(form); }
    function dirty() { return editing && JSON.stringify(item) !== original; }
    export function canLeave() { return !busy && discard(); }
    function discard() { return !dirty() || window.confirm(t.discard); }
    async function load() { data = await listScenarios(); onchange(); }
    async function action(fn) { busy=true; error=''; try { await fn(); } catch(e) { error=e.message; } finally { busy=false; } }
    async function open(id, edit=false) { if (!discard()) return; await action(async()=> { item=await getScenario(id); original=JSON.stringify(item); editing=edit; loadedId=id; remoteChanged=false; }); }
    function fresh() { if (!discard()) return; fromList=true; item={title:'',content:''}; original=JSON.stringify(item); loadedId=''; editing=true; }
    async function save(event) { event.preventDefault(); await action(async()=> { item=item.id ? await updateScenario(item) : await createScenario(item.title,item.content,item.links); original=JSON.stringify(item); remoteChanged=false; loadedId=item.id; editing=false; clearDraft(); await load(); if(fromList) toList(); }); }
    function back() { if (!discard()) return; clearDraft(); toList(); }
    function close() { if (discard()) { clearDraft(); onclose?.(); } }
    async function refreshFromServer() {
        const id=item?.id;
        try {
            await load();
            if(!id) return;
            const fresh=await getScenario(id);
            if(item?.id!==id) return;
            if(fresh.revision!==item.revision) {
                if(editing) remoteChanged=true;
                else { item=fresh; original=JSON.stringify(fresh); remoteChanged=false; }
            }
        } catch(e) { error=e.message; }
    }
    beforeNavigate(({cancel})=>{if(dirty() && !window.confirm(t.discard)) cancel();});
    async function help() {
        if(!discard()) return;
        await action(async()=> {
            const id=item?.id || null;
            if(editing) { item=id ? await getScenario(id):null; editing=false; clearDraft(); }
            let session=$activeTabId;
            let selected=null;
            if(session) { try { selected=await selectedScenario(session); } catch(_) {} }
            if(!id || selected?.scenario_id!==id) {
                const created=await createSession({learningScenarioId:id, skill:'manage-learning-scenarios'});
                session=created.id;
                showSession(session,created.title,null,null,false);
            } else showSession(session);
            if(id) {
                frontendDestination.set({resource:'learning-scenario',id,tab:'view',route:'/learning-scenarios'});
            }
            onclose?.();
        });
    }
    onMount(()=> {
        let wasBusy=false;
        return sidebarBusy.subscribe(value=> { if(wasBusy && !value) void refreshFromServer(); wasBusy=value; });
    });
    onDestroy(()=>clearDraft());
    // The sidebar link of this section, clicked while a scenario is open, returns to the list:
    // not over an unsaved draft unless the teacher agrees.
    onMount(()=> {
        const keepDraft=(event)=>{ if(busy || (dirty() && !window.confirm(t.discard))) event.preventDefault(); };
        window.addEventListener('lamb:section-reset', keepDraft);
        return ()=>window.removeEventListener('lamb:section-reset', keepDraft);
    });
    onMount(()=>action(async()=> { await load(); if(initialId) { item=await getScenario(initialId); original=JSON.stringify(item); loadedId=item.id; editing=initialTab==='edit'; } }));
</script>
<section class="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-5" data-aac-resource={loadedId ? 'learning-scenario' : 'learning-scenarios'} data-aac-id={loadedId} data-aac-tab={loadedId ? (editing ? 'edit':'view') : ''}>
    <PageHeader title={t.plural}>
        {#snippet actions()}
            <Button variant="ai" class="focus-visible:outline-ai!" disabled={busy || $sidebarBusy || (editing && !item?.id)} onclick={help}><Icon name="spark" size={16} />{item?.id ? t.editWithAgent : t.help}</Button>
            {#if !item}<Button variant="primary" disabled={busy} onclick={fresh}><Icon name="plus" />{t.create}</Button>{/if}
            {#if onclose}<Button variant="ghost" onclick={close}>{t.close}</Button>{/if}
        {/snippet}
    </PageHeader>

    {#if error}<Alert tone="danger">{error}</Alert>{/if}
    {#if remoteChanged}
        <Alert tone="warn">
            {t.remoteChanged}
            {#snippet actions()}<Button size="sm" onclick={()=>open(item.id, true)}>{t.reload}</Button>{/snippet}
        </Alert>
    {/if}

    {#if item}
        <div><Button variant="ghost" size="sm" onclick={back} disabled={busy}><Icon name="arrowLeft" size={14} />{t.back}</Button></div>
        {#if editing}
        <Card title={t.singular}>
            <form class="flex flex-col gap-4" bind:this={form} onsubmit={save} oninput={markWorkspaceDirty} onchange={markWorkspaceDirty}>
                <Field id="scenario-title" label={t.title} required>
                    <input id="scenario-title" class={inputClass} required maxlength="200" bind:value={item.title} />
                </Field>
                <Field id="scenario-content" label={t.content}>
                    <textarea id="scenario-content" class="{inputClass} min-h-[50vh]" rows="14" maxlength="20000" bind:value={item.content}></textarea>
                </Field>
                <Field id="scenario-moodle-course" label="Moodle course ID (optional)" class="max-w-xs">
                    <input id="scenario-moodle-course" class={inputClass} type="number" min="1" step="1" value={item.links?.moodle_course_id ?? ''} oninput={event => item.links = event.currentTarget.value ? {moodle_course_id:Number(event.currentTarget.value)} : {}} />
                </Field>
                <div class="flex flex-wrap gap-2">
                    <Button variant="primary" disabled={busy} type="submit">{t.save}</Button>
                    <Button disabled={busy} onclick={cancelEdit}>{t.cancel}</Button>
                </div>
            </form>
        </Card>
        {:else}
        <Card title={item.title}>
            {#snippet aside()}{#if data.default_id===item.id}<Badge tone="success">{t.default}</Badge>{/if}{/snippet}
            <div class="flex flex-col gap-4">
                <div class="text-sm whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">{item.content}</div>
                {#if item.links?.moodle_course_id}<p class="text-sm text-muted tabular-nums">Moodle course ID: {item.links.moodle_course_id}</p>{/if}
                <div class="flex flex-wrap gap-2 border-t border-line pt-4">
                    <Button disabled={busy} onclick={()=>{ original=JSON.stringify(item); editing=true; }}><Icon name="edit" size={16} />{t.edit}</Button>
                    <Button disabled={busy} onclick={()=>action(async()=>{item=await duplicateScenario(item.id, `${item.title.slice(0,180)} (${t.copy})`); loadedId=item.id; await load();})}>{t.duplicate}</Button>
                    <Button disabled={busy} onclick={()=>action(async()=>{await defaultScenario(data.default_id===item.id ? null:item.id); await load();})}>{data.default_id===item.id ? t.clearDefault:t.setDefault}</Button>
                    <Button class="sm:ml-auto" disabled={busy} onclick={()=>askRemove(item)}>{t.remove}</Button>
                </div>
            </div>
        </Card>
        {/if}
    {:else}
        <!-- Useful the first time, noise afterwards: closed unless there is nothing in the list yet -->
        <details class="max-w-prose text-sm" open={!busy && data.scenarios.length === 0}>
            <summary class="cursor-pointer font-semibold text-muted hover:text-ink">{$locale ? $_('learningScenarios.whatIs', { default: 'What is a learning scenario?' }) : 'What is a learning scenario?'}</summary>
            <p class="mt-2 text-muted">{t.hint}</p>
        </details>
        <div class="rounded-xl border border-line bg-surface">
            {#if data.scenarios.length}
            <ul>
                {#each data.scenarios as scenario (scenario.id)}
                <li class="relative flex items-center gap-4 border-b border-line px-5 py-3 last:border-b-0 hover:bg-canvas">
                    <div class="min-w-0 flex-1">
                        <button type="button" disabled={busy} onclick={()=>editFromList(scenario.id)} class="block max-w-full cursor-pointer truncate text-left text-sm font-semibold text-ink after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default">{scenario.title}</button>
                        {#if scenario.content}<p class="truncate text-sm text-muted">{scenario.content}</p>{/if}
                    </div>
                    {#if data.default_id===scenario.id}<Badge tone="success">{t.default}</Badge>{/if}
                    <span class="hidden w-28 shrink-0 text-right text-sm whitespace-nowrap text-muted md:block" title={scenario.updated_at}>{updated(scenario.updated_at)}</span>
                    <Menu class="shrink-0" label={t.singular} items={rowActions(scenario)} onselect={(id)=>runRowAction(scenario, id)} />
                </li>
                {/each}
            </ul>
            {:else if !busy}
            <EmptyState title={t.none}><Button variant="primary" onclick={fresh}><Icon name="plus" />{t.create}</Button></EmptyState>
            {/if}
        </div>
    {/if}
</section>

<ConfirmationModal
    bind:isOpen={confirmingRemove}
    title={t.remove}
    message={t.confirmRemove}
    confirmText={t.remove}
    cancelText={t.cancel}
    variant="danger"
    onconfirm={remove}
    oncancel={()=>{ removing=null; }}
/>
