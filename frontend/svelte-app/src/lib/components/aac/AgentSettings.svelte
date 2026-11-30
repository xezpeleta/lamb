<script>
    import { onMount } from 'svelte';
    import { _ } from 'svelte-i18n';
    import axios from 'axios';
    import { getApiUrl } from '$lib/config';
    import { renderMarkdownSafe } from '$lib/utils/sanitize';
    import { Alert, Button, Field, Spinner, inputClass } from '$lib/ui';
    let { org = null } = $props();
    const blank = () => ({provider:'', model:'', language_fallbacks:{},pack_line:'stable',pack_dev_mode:false,utility_provider:'',utility_model:''});
    let settings = $state(blank());
    // An organization follows a line of the knowledge pack (stable, a previous stable, rc or beta), never a version.
    /** @type {{line:string, version:string|null, development:boolean, summary:string, about:string}[]} */
    let packLines = $state([]);
    /** @type {{retired_version:string, line:string}|null} */
    let packNotice = $state(null);
    let toolsReference = $state('');
    let openLine = $state('');
    const lineLabels = {stable:'aacSettings.stable', 'legacy-1':'aacSettings.legacy1', 'legacy-2':'aacSettings.legacy2', rc:'aacSettings.rc', beta:'aacSettings.beta'};
    // rc and beta appear only in development mode; an empty previous-version line is not shown at all.
    let visibleLines = $derived(packLines.filter(row => row.development ? settings.pack_dev_mode : (row.line === 'stable' || row.version)));
    let warnings = $state([]);
    let models = $state({});
    let inherited = $state({});
    let loading = $state(true); let saving = $state(false); let error = $state(''); let saved = $state(false);
    const languages = {en:'English',es:'Español',ca:'Català',eu:'Euskara'};
    const endpoint = () => getApiUrl('/admin/org-admin/settings/aac') + (org ? `?org=${encodeURIComponent(org)}` : '');
    const headers = () => ({Authorization: `Bearer ${localStorage.getItem('userToken')}`});
    onMount(async () => {
        try { const {data} = await axios.get(endpoint(), {headers:headers()});
            settings = {...blank(),...data.settings}; models=data.models; inherited=data.inherited_model; warnings=data.warnings || [];
            packLines=data.pack_lines || []; packNotice=data.pack_notice || null; toolsReference=data.tools_reference || '';
        } catch(e) { error=e.response?.data?.detail || e.message; } finally {loading=false;}
    });
    function setFallback(source, target) {
        const next={...settings.language_fallbacks};if(target)next[source]=target;else delete next[source];
        settings={...settings,language_fallbacks:next};saved=false;
    }
    function setDevelopmentMode(on) {
        const line = !on && packLines.find(row => row.line === settings.pack_line)?.development ? 'stable' : settings.pack_line;
        settings={...settings,pack_dev_mode:on,pack_line:line};saved=false;
    }
    async function save() {
        saving=true;error='';saved=false;
        try { const {data}=await axios.put(endpoint(),settings,{headers:headers()});settings={...blank(),...data.settings};saved=true;packNotice=null; }
        catch(e) { error=e.response?.data?.detail || e.message; } finally {saving=false;}
    }
</script>
<section class="rounded-xl border border-line bg-surface" aria-label={$_('aacSettings.settingsTitle')}>
    <div class="flex flex-col gap-1 px-5 pt-4">
        <h2 class="text-sm font-bold text-ink">LAMB LEGATUS</h2>
        <p class="max-w-prose text-sm text-muted">{$_('aacSettings.settingsIntro')}</p>
    </div>
    <div class="flex max-w-3xl flex-col gap-6 px-5 py-4">
    {#if error}<Alert tone="danger">{error}</Alert>{/if}
    {#each warnings as warning}<p role="alert" class="rounded-lg border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">{warning}</p>{/each}
    {#if loading}<p class="flex items-center gap-2 text-sm text-muted"><Spinner />{$_('aacSettings.loadingSettings')}</p>{:else}
    <div class="grid gap-4 sm:grid-cols-2">
        <Field id="aac-provider" label={$_('aacSettings.provider')}>
            <select id="aac-provider" aria-label={$_('aacSettings.provider')} class={inputClass} bind:value={settings.provider} onchange={() => {settings.model='';saved=false;}}>
                <option value="">{$_('aacSettings.useDefault')}</option>
                {#each Object.keys(models) as provider}<option value={provider}>{provider}</option>{/each}
                {#if settings.provider && !(settings.provider in models)}<option value={settings.provider}>{settings.provider} ({$_('aacSettings.notEnabled')})</option>{/if}
            </select>
        </Field>
        <Field id="aac-model" label={$_('aacSettings.model')}>
            {#if settings.provider && !(models[settings.provider] || []).length}
            <input id="aac-model" aria-label={$_('aacSettings.model')} class={inputClass} bind:value={settings.model} oninput={() => saved=false} />
            {:else}
            <select id="aac-model" aria-label={$_('aacSettings.model')} class={inputClass} bind:value={settings.model} disabled={!settings.provider} onchange={() => saved=false}>
                <option value="">{settings.provider ? $_('aacSettings.selectModel') : ([inherited.provider, inherited.model].filter(Boolean).join('/') || $_('aacSettings.orgDefault'))}</option>
                {#each models[settings.provider] || [] as model}<option value={model}>{model}</option>{/each}
                {#if settings.model && !(models[settings.provider] || []).includes(settings.model)}<option value={settings.model}>{settings.model} ({$_('aacSettings.savedSelection')})</option>{/if}
            </select>
            {/if}
        </Field>
    </div>

    <div class="flex flex-col gap-3 border-t border-line pt-5">
        <div>
            <h3 class="text-sm font-bold text-ink">{$_('aacSettings.knowledgePack')}</h3>
            <p class="mt-1 max-w-prose text-sm text-muted">{$_('aacSettings.packIntro')}</p>
        </div>
        {#if packNotice}<p role="note" class="rounded-lg border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn" data-pack-notice>{$_('aacSettings.retiredNotice', {values:{version:packNotice.retired_version, line:$_(lineLabels[packNotice.line] || lineLabels.stable)}})}</p>{/if}
        <div role="radiogroup" aria-label={$_('aacSettings.packChoice')} class="overflow-hidden rounded-lg border border-line">
            {#each visibleLines as row (row.line)}
            <div class="border-b border-line px-4 py-3 last:border-b-0" data-pack-line={row.line}>
                <label class="flex items-start gap-3 {row.version ? 'cursor-pointer' : ''}">
                    <input type="radio" name="pack-line" class="mt-0.5 border-line text-accent focus:ring-accent disabled:opacity-50" value={row.line} checked={settings.pack_line === row.line} disabled={!row.version}
                        onchange={() => {settings={...settings,pack_line:row.line};saved=false;}} />
                    <span class="min-w-0 text-sm">
                        <span class="font-semibold text-ink">{$_(lineLabels[row.line])}</span>
                        {#if row.version}<code class="ml-2 font-mono text-xs text-muted">{row.version}</code>{:else}<span class="ml-2 text-muted">{$_('aacSettings.lineEmpty')}</span>{/if}
                        {#if row.summary}<span class="block text-muted">{row.summary}</span>{/if}
                    </span>
                </label>
                {#if row.about}
                <button type="button" class="mt-1 ml-7 cursor-pointer text-sm font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-expanded={openLine === row.line}
                    onclick={() => openLine = openLine === row.line ? '' : row.line}>{$_(openLine === row.line ? 'aacSettings.hideVersion' : 'aacSettings.whatsInVersion')}</button>
                {#if openLine === row.line}
                <article class="pack-about prose prose-sm mt-3 max-w-none overflow-x-auto border-t border-line pt-3 text-ink" data-pack-about={row.line}>{@html renderMarkdownSafe(row.about, {breaks:false})}</article>
                {/if}
                {/if}
            </div>
            {/each}
        </div>
        <label class="flex cursor-pointer items-start gap-3">
            <input type="checkbox" class="mt-0.5 rounded border-line text-accent focus:ring-accent" checked={settings.pack_dev_mode} onchange={e => setDevelopmentMode(e.currentTarget.checked)} />
            <span class="text-sm font-semibold text-ink">{$_('aacSettings.devMode')}<span class="block text-xs font-normal text-muted">{$_('aacSettings.devModeHelp')}</span></span>
        </label>
        {#if toolsReference}
        <details class="rounded-lg border border-line px-4 py-3">
            <summary class="cursor-pointer text-sm font-semibold text-ink">{$_('aacSettings.toolsTitle')}</summary>
            <p class="my-2 text-sm text-muted">{$_('aacSettings.toolsIntro')}</p>
            <pre class="max-h-80 overflow-auto rounded-md bg-sunken p-3 font-mono text-xs whitespace-pre-wrap text-ink">{toolsReference}</pre>
        </details>
        {/if}
    </div>

    <div class="flex flex-col gap-3 border-t border-line pt-5">
        <div>
            <h3 class="text-sm font-bold text-ink">{$_('aacSettings.utilityTitle')}</h3>
            <p class="mt-1 max-w-prose text-sm text-muted">{$_('aacSettings.utilityIntro')}</p>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
            <Field id="aac-utility-provider" label={$_('aacSettings.utilityProvider')}>
                <select id="aac-utility-provider" aria-label={$_('aacSettings.utilityProvider')} class={inputClass} bind:value={settings.utility_provider} onchange={() => {settings.utility_model='';saved=false;}}>
                    <option value="">{$_('aacSettings.disabled')}</option>{#each Object.keys(models) as provider}<option value={provider}>{provider}</option>{/each}
                    {#if settings.utility_provider && !(settings.utility_provider in models)}<option value={settings.utility_provider}>{settings.utility_provider} ({$_('aacSettings.notEnabled')})</option>{/if}
                </select>
            </Field>
            <Field id="aac-utility-model" label={$_('aacSettings.utilityModel')}>
                {#if settings.utility_provider && !(models[settings.utility_provider] || []).length}
                <input id="aac-utility-model" aria-label={$_('aacSettings.utilityModel')} class={inputClass} bind:value={settings.utility_model} oninput={() => saved=false} />
                {:else}
                <select id="aac-utility-model" aria-label={$_('aacSettings.utilityModel')} class={inputClass} bind:value={settings.utility_model} disabled={!settings.utility_provider} onchange={() => saved=false}>
                    <option value="">{$_('aacSettings.selectModel')}</option>{#each models[settings.utility_provider] || [] as model}<option value={model}>{model}</option>{/each}
                    {#if settings.utility_model && !(models[settings.utility_provider] || []).includes(settings.utility_model)}<option value={settings.utility_model}>{settings.utility_model} ({$_('aacSettings.savedSelection')})</option>{/if}
                </select>
                {/if}
            </Field>
        </div>
    </div>

    <div class="flex flex-col gap-3 border-t border-line pt-5">
        <div>
            <h3 class="text-sm font-bold text-ink">{$_('aacSettings.languageSupport')}</h3>
            <p class="mt-1 max-w-prose text-sm text-muted">{$_('aacSettings.languageIntro')}</p>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
            {#each Object.entries(languages) as [code,name]}
            <Field id="aac-fallback-{code}" label={name}>
                <select id="aac-fallback-{code}" aria-label={$_('aacSettings.fallback', {values:{name}})} class={inputClass} value={settings.language_fallbacks[code] || ''} onchange={e => setFallback(code,e.target.value)}>
                    <option value="">{$_('aacSettings.supported', {values:{name}})}</option>
                    {#each Object.entries(languages).filter(([other]) => other!==code) as [other,label]}<option value={other}>{$_('aacSettings.unsupported', {values:{name:label}})}</option>{/each}
                </select>
            </Field>
            {/each}
        </div>
    </div>

    <div class="flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <Button variant="primary" onclick={save} disabled={saving || (!!settings.provider && !settings.model) || (!!settings.utility_provider && !settings.utility_model)}>{saving?$_('aacSettings.saving'):$_('aacSettings.saveSettings')}</Button>
        {#if saved}<span role="status" class="text-sm font-medium text-success">{$_('aacSettings.settingsSaved')}</span>{/if}
    </div>
    {/if}
    </div>
</section>

<style>
    .pack-about :global(table) { border-collapse: collapse; font-size: 0.85rem; }
    .pack-about :global(th), .pack-about :global(td) { border: 1px solid var(--color-line); padding: 0.3rem 0.5rem; text-align: left; vertical-align: top; }
    .pack-about :global(h2) { font-size: 1rem; font-weight: 600; margin: 0.9rem 0 0.3rem; }
    /* The typography styles print backticks around inline code; a guide name is shown without them. */
    .pack-about :global(code)::before, .pack-about :global(code)::after { content: none; }
</style>
