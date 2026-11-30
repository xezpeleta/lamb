<script>
    import { onMount } from 'svelte';
    import { locale } from '$lib/i18n';
    import { getConfig } from '$lib/config.js';
    import { listApiKeys, createApiKey, revokeApiKey } from '$lib/services/apiKeysService';
    import { apiKeysText } from '$lib/utils/apiKeysText';
    import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
    import { Alert, Badge, Button, Card, CopyField, EmptyState, Field, Icon, PageHeader, Spinner, inputClass, tableClass } from '$lib/ui';

    const text = $derived(apiKeysText($locale));
    let keys = $state([]), loading = $state(true), enabled = $state(true), error = $state('');
    let label = $state(''), days = $state(''), busy = $state(false), created = $state(null);
    /** The key waiting for the teacher to confirm its revocation. @type {any} */
    let revoking = $state(null);
    let showRevoke = $state(false);
    const apiBase = (getConfig().api?.lambServer || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '') + '/v1';

    async function load() {
        loading = true; error = '';
        try { keys = await listApiKeys(); enabled = true; }
        catch (e) { if (/not enabled/i.test(e.message)) enabled = false; else error = text.error; }
        finally { loading = false; }
    }
    onMount(load);

    async function create(event) {
        event.preventDefault();
        busy = true; error = '';
        try {
            created = await createApiKey(label.trim(), days ? Number(days) : null);
            label = ''; days = '';
            await load();
        } catch (_) { error = text.error; }
        finally { busy = false; }
    }
    function askRevoke(key) { revoking = key; showRevoke = true; }
    async function revoke() {
        const key = revoking;
        showRevoke = false; revoking = null;
        if (!key) return;
        error = '';
        try { await revokeApiKey(key.id); await load(); } catch (_) { error = text.error; }
    }
    function when(seconds) {
        return seconds ? new Intl.DateTimeFormat($locale || 'en', {dateStyle:'medium', timeStyle:'short'}).format(new Date(seconds * 1000)) : text.never;
    }
</script>

<svelte:head><title>{text.title} · LAMB</title></svelte:head>

<div class="mx-auto flex w-full max-w-6xl flex-col gap-5" data-api-keys>
    <PageHeader title={text.title} description={text.intro} />

    {#if error}<Alert tone="danger">{error}</Alert>{/if}

    {#if loading}
        <p class="flex items-center justify-center gap-2 py-6 text-sm text-muted" role="status"><Spinner />{text.loading}</p>
    {:else if !enabled}
        <div data-api-keys-disabled><Alert tone="warn">{text.disabled}</Alert></div>
    {:else}
        {#if created}
            <section class="flex flex-col gap-3 rounded-xl border border-success/30 bg-success-soft px-5 py-4" aria-live="polite" data-new-key>
                <p class="text-sm font-semibold text-success">{text.created}</p>
                <div data-new-key-value={created.api_key}><CopyField label={text.prefix} value={created.api_key} /></div>
                <div><Button size="sm" onclick={() => { created = null; }}>{text.done}</Button></div>
            </section>
        {/if}

        <Card>
            <form onsubmit={create} class="flex max-w-3xl flex-wrap items-end gap-3">
                <Field id="api-key-label" label={text.label} class="min-w-48 flex-1">
                    <input id="api-key-label" class={inputClass} bind:value={label} maxlength="100" placeholder={text.labelHint} />
                </Field>
                <Field id="api-key-days" label={text.expires} class="w-full sm:w-56">
                    <input id="api-key-days" class={inputClass} type="number" min="1" max="365" bind:value={days} />
                </Field>
                <Button variant="primary" type="submit" disabled={busy}>
                    {#if busy}<Spinner />{:else}<Icon name="plus" />{/if}{text.create}
                </Button>
            </form>
        </Card>

        {#if !keys.length}
            <div class="rounded-xl border border-line bg-surface"><EmptyState title={text.none} /></div>
        {:else}
            <div class={tableClass.wrap}>
                <table class={tableClass.table}>
                    <thead>
                        <tr>
                            <th class={tableClass.th}>{text.prefix}</th>
                            <th class={tableClass.th}>{text.label}</th>
                            <th class={tableClass.th}>{text.status}</th>
                            <th class={tableClass.th}>{text.createdAt}</th>
                            <th class={tableClass.th}>{text.lastUsed}</th>
                            <th class={tableClass.th}>{text.expiresAt}</th>
                            <th class={tableClass.th}></th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each keys as key (key.id)}
                            <tr class={tableClass.tr} data-api-key={key.id}>
                                <td class={tableClass.td}><code class="font-mono text-xs whitespace-nowrap">{key.key_prefix}…</code></td>
                                <td class={tableClass.td}>{key.label || ''}</td>
                                <td class={tableClass.td}>
                                    {#if key.status === 'active'}<Badge tone="success" dot>{text.active}</Badge>{:else}<Badge dot>{text.revoked}</Badge>{/if}
                                </td>
                                <td class="{tableClass.td} whitespace-nowrap text-muted tabular-nums">{when(key.created_at)}</td>
                                <td class="{tableClass.td} whitespace-nowrap text-muted tabular-nums">{when(key.last_used_at)}</td>
                                <td class="{tableClass.td} whitespace-nowrap text-muted tabular-nums">{when(key.expires_at)}</td>
                                <td class="{tableClass.td} text-right">
                                    {#if key.status === 'active'}<Button variant="ghost" size="sm" onclick={() => askRevoke(key)}>{text.revoke}</Button>{/if}
                                </td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        {/if}

        <Card title={text.usage}>
            <pre class="overflow-x-auto rounded-lg bg-sunken p-3 font-mono text-xs text-ink"><code>curl {apiBase}/models \
  -H "Authorization: Bearer $LAMB_API_KEY"

curl {apiBase}/chat/completions \
  -H "Authorization: Bearer $LAMB_API_KEY" -H "Content-Type: application/json" \
  -d '{"{"}"model": "lamb_assistant.ID", "messages": [{"{"}"role": "user", "content": "Hello"{"}"}]{"}"}'</code></pre>
        </Card>
    {/if}
</div>

<ConfirmationModal
    bind:isOpen={showRevoke}
    title={text.revoke}
    message={text.confirmRevoke}
    confirmText={text.revoke}
    variant="danger"
    onconfirm={revoke}
    oncancel={() => { revoking = null; }}
/>
