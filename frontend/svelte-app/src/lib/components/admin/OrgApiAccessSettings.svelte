<script>
    import { locale } from '$lib/i18n';
    import { getApiAccess, setApiAccess } from '$lib/services/apiKeysService';
    import { apiKeysText } from '$lib/utils/apiKeysText';
    import { Button, Card } from '$lib/ui';
    let { orgSlug = null } = $props();
    const text = $derived(apiKeysText($locale));
    let enabled = $state(false), loaded = $state(false), saving = $state(false), saved = $state(false), error = $state('');
    $effect(() => {
        const slug = orgSlug;
        loaded = false; error = '';
        getApiAccess(slug).then(r => { enabled = r.api_access === true; loaded = true; }).catch(() => { error = text.error; });
    });
    async function save() {
        saving = true; saved = false; error = '';
        try { enabled = (await setApiAccess(orgSlug, enabled)).api_access === true; saved = true; }
        catch (_) { error = text.error; }
        finally { saving = false; }
    }
</script>
<div class="max-w-3xl" data-org-api-access>
    <Card title={text.adminTitle}>
        <div class="flex flex-col gap-3">
            {#if error}<p class="text-sm text-danger" role="alert">{error}</p>{/if}
            <label for="org-api-access" class="flex items-center gap-2 text-sm text-ink">
                <input id="org-api-access" type="checkbox" bind:checked={enabled} disabled={!loaded} class="h-4 w-4 rounded border-line text-accent focus:ring-accent disabled:opacity-50" />
                {text.adminLabel}
            </label>
            <p class="text-xs text-muted">{text.adminHint}</p>
            <div class="flex flex-wrap items-center gap-3">
                <Button onclick={save} disabled={!loaded || saving}>{text.save}</Button>
                {#if saved}<span class="text-sm text-success" role="status">{text.saved}</span>{/if}
            </div>
        </div>
    </Card>
</div>
