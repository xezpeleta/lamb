<script>
    import { onMount } from 'svelte';
    import { _ } from '$lib/i18n';
    import { apiFetch } from '$lib/services/apiClient';
    import { Alert, Button, Spinner, inputClass } from '$lib/ui';

    // Optional LMS admission for LTI 1.1 (backend/lamb/lti_access.py). `global` is the system
    // administrator's whitelist; otherwise the lock of one organization. An installation is
    // named by the identifier its LMS sends, and is chosen rather than typed wherever possible.
    /** @type {{ global?: boolean, org?: string | null }} */
    let { global = false, org = null } = $props();
    let loading = $state(true);
    let saving = $state(false);
    let error = $state('');
    let notice = $state('');
    /** @type {string[]} */ let instances = $state([]);
    /** @type {string[]} */ let seen = $state([]);
    /** @type {string[]} */ let allowed = $state([]);
    let enabled = $state(false);
    let restricted = $state(false);
    let mine = $state('');
    let canType = $state(false);
    let typed = $state('');
    let suggestions = $derived(seen.filter(v => !instances.includes(v) && v !== mine));
    const endpoint = () => global ? '/admin/lti-access'
        : `/admin/org-admin/settings/lti-access${org ? `?org=${encodeURIComponent(org)}` : ''}`;

    /** @param {'GET' | 'PUT'} method @param {any} [body] */
    async function request(method, body) {
        const response = await apiFetch(endpoint(), {
            method, ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
        });
        const data = await response.json();
        if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : $_('ltiAccess.saveError'));
        return data;
    }

    /** @param {any} data */
    function apply(data) {
        seen = data.seen_instances || [];
        allowed = data.allowed_instances || [];
        restricted = Boolean(data.whitelist_enabled);
        if (global) { enabled = restricted; instances = [...allowed]; canType = true; }
        else { instances = data.locked_instances || []; mine = data.my_instance || ''; canType = Boolean(data.can_type); }
    }

    onMount(async () => {
        try { apply(await request('GET')); }
        catch (e) { error = e instanceof Error ? e.message : $_('ltiAccess.loadError'); }
        finally { loading = false; }
    });

    /** @param {any} body */
    async function save(body) {
        saving = true; error = ''; notice = '';
        try {
            apply(await request('PUT', body));
            notice = $_('ltiAccess.saved');
            window.dispatchEvent(new CustomEvent('lamb-lti-access-changed'));
        } catch (e) { error = e instanceof Error ? e.message : $_('ltiAccess.saveError'); }
        finally { saving = false; }
    }

    /** The whitelist is edited and then saved; the lock is saved at each step. @param {string[]} next */
    function change(next) {
        if (global) instances = next;
        else save({ locked_instances: next });
    }
    /** @param {string} value */
    const add = value => { const v = value.trim(); if (v && !instances.includes(v)) change([...instances, v]); };
    /** @param {string} value */
    const remove = value => change(instances.filter(v => v !== value));
    function addTyped() { add(typed); typed = ''; }
    /** @param {SubmitEvent} event */
    function saveWhitelist(event) {
        event.preventDefault();
        save({ whitelist_enabled: enabled, allowed_instances: instances });
    }
</script>
<section class="max-w-3xl rounded-xl border border-line bg-surface" data-lti-access={global ? 'global' : 'organization'}>
    <div class="px-5 pt-4">
        <h2 class="text-sm font-bold text-ink">{$_(global ? 'ltiAccess.globalTitle' : 'ltiAccess.title')}</h2>
        <p class="mt-1 text-sm text-muted">{$_(global ? 'ltiAccess.globalIntro' : 'ltiAccess.intro')}</p>
    </div>
    <div class="flex flex-col gap-4 px-5 py-4">
        {#if error}<Alert tone="danger">{error}</Alert>{/if}
        {#if notice}<Alert tone="success">{notice}</Alert>{/if}
        {#if loading}
            <p class="flex items-center gap-2 text-sm text-muted"><Spinner />{$_('ltiAccess.loading')}</p>
        {:else}
            <form onsubmit={saveWhitelist} class="flex flex-col gap-4">
                {#if global}
                    <label class="flex items-center gap-2 text-sm text-ink"><input type="checkbox" bind:checked={enabled} class="h-4 w-4 rounded border-line text-accent focus:ring-accent" /> {$_('ltiAccess.restrict')}</label>
                    {#if enabled && instances.length === 0}<p class="text-sm text-warn">{$_('ltiAccess.emptyWarning')}</p>{/if}
                {:else}
                    <p class="text-sm font-semibold text-ink" data-lti-lock-state={instances.length ? 'locked' : 'open'}>
                        {$_(instances.length ? 'ltiAccess.lockedTo' : 'ltiAccess.unlocked')}
                    </p>
                {/if}
                {#if instances.length}
                    <ul class="rounded-lg border border-line" aria-label={$_('ltiAccess.listLabel')}>
                        {#each instances as instance (instance)}
                            <li class="flex items-center justify-between gap-3 border-b border-line px-3 py-1.5 last:border-b-0">
                                <code class="font-mono text-xs break-all text-ink">{instance}</code>
                                <Button size="sm" variant="ghost" class="shrink-0" disabled={saving} onclick={() => remove(instance)}
                                    aria-label={$_('ltiAccess.removeNamed', { values: { instance } })}>{$_('ltiAccess.remove')}</Button>
                            </li>
                        {/each}
                    </ul>
                {/if}
                {#if !global}
                    {#if mine && !instances.includes(mine)}
                        <p class="text-sm text-ink">{$_('ltiAccess.mine', { values: { instance: mine } })}</p>
                        <div>
                            <Button disabled={saving} onclick={() => add(mine)}>
                                {$_(instances.length ? 'ltiAccess.addMine' : 'ltiAccess.lockMine', { values: { instance: mine } })}
                            </Button>
                        </div>
                    {:else if !mine && !canType && suggestions.length === 0 && instances.length === 0}
                        <p class="text-sm text-muted">{$_('ltiAccess.noMine')}</p>
                    {/if}
                {/if}
                {#if suggestions.length}
                    <div class="flex flex-col gap-1.5">
                        <p class="text-sm text-ink">{$_(global ? 'ltiAccess.seenGlobal' : 'ltiAccess.seen')}</p>
                        <ul>
                            {#each suggestions as instance (instance)}
                                <li class="flex items-center justify-between gap-3 py-1">
                                    <code class="font-mono text-xs break-all text-ink">{instance}</code>
                                    <Button size="sm" class="shrink-0" disabled={saving} onclick={() => add(instance)}
                                        aria-label={$_('ltiAccess.addNamed', { values: { instance } })}>{$_('ltiAccess.add')}</Button>
                                </li>
                            {/each}
                        </ul>
                    </div>
                {/if}
                {#if canType}
                    <div class="flex flex-col gap-1.5">
                        <label for="lti-access-typed" class="text-sm font-semibold text-ink">{$_('ltiAccess.typeLabel')}</label>
                        <div class="flex flex-wrap items-center gap-2">
                            <input id="lti-access-typed" type="text" bind:value={typed} maxlength="255" placeholder="moodle.example.edu" class="{inputClass} min-w-0 flex-1" />
                            <Button disabled={saving || !typed.trim()} onclick={addTyped}>{$_('ltiAccess.addTyped')}</Button>
                        </div>
                        <p class="text-xs text-muted">{$_('ltiAccess.typeHelp')}</p>
                    </div>
                {/if}
                {#if !global && restricted}
                    <p class="text-sm text-muted">{$_('ltiAccess.whitelistNote', { values: { list: allowed.join(', ') || $_('ltiAccess.none') } })}</p>
                {/if}
                {#if global}
                    <div>
                        <Button type="submit" disabled={saving}>{$_(saving ? 'ltiAccess.saving' : 'ltiAccess.save')}</Button>
                    </div>
                {/if}
            </form>
        {/if}
    </div>
</section>
