<script>
    // Creator codes of one organization and the text an instructor without an account reads (#562).
    // The backend is creator_interface/lti_onboarding_router.py; a code's value exists only in the
    // response that creates it, so it is kept here until the admin dismisses it and never reloaded.
    import { onMount, onDestroy } from 'svelte';
    import { _, locale } from '$lib/i18n';
    import { apiFetch } from '$lib/services/apiClient';
    import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
    import { Alert, Badge, Button, Field, Icon, Spinner, inputClass, tableClass } from '$lib/ui';

    /** @type {{ org?: string | null }} */
    let { org = null } = $props();

    let loading = $state(true);
    let loadError = $state('');

    /** @type {any[]} */
    let codes = $state([]);
    let codesAvailable = $state(true);
    let codesError = $state('');
    let codesNotice = $state('');
    let creating = $state(false);
    /** @type {number | null} */
    let togglingId = $state(null);
    let form = $state({ label: '', expires: '', maxUses: '' });
    /** @type {{ code: string, label: string } | null} */
    let created = $state(null);
    let copied = $state(false);
    let copyFailed = $state(false);

    let pageText = $state(''); // the organization's own text; empty when it has none
    let effectiveText = $state(''); // what an instructor reads now
    let textLimit = $state(4000);
    let draft = $state('');
    let textError = $state('');
    let textNotice = $state('');
    let savingText = $state(false);
    let confirmRestore = $state(false);

    const LABEL_LIMIT = 120;
    /** @type {Record<string, 'success' | 'neutral' | 'warn'>} */
    const statusTones = { active: 'success', disabled: 'neutral', expired: 'warn', used_up: 'warn' };

    let dateFormat = $derived(new Intl.DateTimeFormat($locale || 'en', { dateStyle: 'medium' }));
    let overLimit = $derived(draft.length > textLimit);
    let textChanged = $derived(draft !== pageText);

    /** @param {Date} date */
    const localDay = (date) =>
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const today = localDay(new Date());

    /**
     * A code with an expiry date works through that whole day, in the admin's own time zone.
     * @param {string} day - YYYY-MM-DD, as a date input gives it
     */
    function endOfDay(day) {
        const [year, month, date] = day.split('-').map(Number);
        return Math.floor(new Date(year, month - 1, date, 23, 59, 59).getTime() / 1000);
    }

    const endpoint = (suffix = '') =>
        `/admin/org-admin/settings/creator-codes${suffix}${org ? `?org=${encodeURIComponent(org)}` : ''}`;

    /**
     * @param {string} [suffix]
     * @param {string} [method]
     * @param {any} [body]
     */
    async function request(suffix = '', method = 'GET', body = undefined) {
        const response = await apiFetch(
            endpoint(suffix),
            body === undefined
                ? { method }
                : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
        );
        const data = await response.json().catch(() => null);
        if (!response.ok) {
            const detail = data?.detail;
            // A validation error (422) carries a list of problems instead of one sentence.
            const said = Array.isArray(detail) ? detail.map((item) => item?.msg).filter(Boolean).join(' ') : detail;
            throw Object.assign(new Error('creator codes request refused'), {
                detail: typeof said === 'string' ? said : ''
            });
        }
        return data;
    }

    /** What the API said, or a general message when it said nothing (network, expired session). */
    const messageOf = (/** @type {any} */ error) => error?.detail || $_('creatorCodes.requestFailed');

    /** @type {{ codes: any, text: any }} */
    const timers = { codes: null, text: null };
    /**
     * @param {'codes' | 'text'} area
     * @param {string} message
     */
    function notify(area, message) {
        const set = (/** @type {string} */ value) => {
            if (area === 'codes') codesNotice = value;
            else textNotice = value;
        };
        set(message);
        clearTimeout(timers[area]);
        timers[area] = setTimeout(() => set(''), 3000);
    }
    onDestroy(() => {
        clearTimeout(timers.codes);
        clearTimeout(timers.text);
    });

    async function load() {
        loading = true;
        loadError = '';
        try {
            const data = await request();
            codes = data.codes || [];
            codesAvailable = data.codes_available !== false;
            pageText = data.page_text || '';
            effectiveText = data.effective_page_text || data.default_page_text || '';
            textLimit = data.page_text_limit || 4000;
            draft = pageText;
        } catch (error) {
            loadError = messageOf(error);
        } finally {
            loading = false;
        }
    }
    onMount(load);

    /** @param {SubmitEvent} event */
    async function createCode(event) {
        event.preventDefault();
        codesError = '';
        const typed = form.maxUses === null || form.maxUses === undefined ? '' : String(form.maxUses).trim();
        const maxUses = typed === '' ? null : Number(typed);
        if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) {
            codesError = $_('creatorCodes.form.maxUsesInvalid');
            return;
        }
        creating = true;
        try {
            const { code, ...row } = await request('', 'POST', {
                label: form.label.trim(),
                expires_at: form.expires ? endOfDay(form.expires) : null,
                max_uses: maxUses
            });
            codes = [row, ...codes];
            created = { code, label: row.label || '' };
            copied = false;
            copyFailed = false;
            form = { label: '', expires: '', maxUses: '' };
        } catch (error) {
            codesError = messageOf(error);
        } finally {
            creating = false;
        }
    }

    async function copyCode() {
        if (!created) return;
        copyFailed = false;
        try {
            await navigator.clipboard.writeText(created.code);
            copied = true;
        } catch {
            copied = false;
            copyFailed = true;
        }
    }

    function dismissCode() {
        created = null;
        copied = false;
        copyFailed = false;
    }

    /** @param {any} code */
    async function toggleCode(code) {
        codesError = '';
        togglingId = code.id;
        try {
            const updated = await request(`/${code.id}`, 'PUT', { enabled: !code.enabled });
            codes = codes.map((item) => (item.id === updated.id ? updated : item));
            notify(
                'codes',
                $_(updated.enabled ? 'creatorCodes.list.enabledNotice' : 'creatorCodes.list.disabledNotice', {
                    values: { hint: updated.hint }
                })
            );
        } catch (error) {
            codesError = messageOf(error);
        } finally {
            togglingId = null;
        }
    }

    /** @param {string} text - empty restores the default */
    async function saveText(text) {
        textError = '';
        savingText = true;
        try {
            const data = await request('/page-text', 'PUT', { page_text: text });
            pageText = data.page_text || '';
            effectiveText = data.effective_page_text || effectiveText;
            draft = pageText;
            notify('text', $_(pageText ? 'creatorCodes.text.saved' : 'creatorCodes.text.restored'));
        } catch (error) {
            textError = messageOf(error);
        } finally {
            savingText = false;
            confirmRestore = false;
        }
    }

    /** @param {SubmitEvent} event */
    function submitText(event) {
        event.preventDefault();
        if (draft.trim() !== '') saveText(draft);
        // Saving nothing removes the organization's text, so it goes through the same question as the button.
        else if (pageText) confirmRestore = true;
        else draft = '';
    }
</script>
<section class="max-w-3xl rounded-xl border border-line bg-surface" aria-labelledby="creator-codes-title" data-creator-codes>
    <div class="px-5 pt-4">
        <h2 id="creator-codes-title" class="text-sm font-bold text-ink">{$_('creatorCodes.title')}</h2>
        <p class="mt-1 text-sm text-muted">{$_('creatorCodes.intro')}</p>
        {#if codesAvailable}
            <p class="mt-1 text-sm text-muted">{$_('creatorCodes.separate')}</p>
        {/if}
    </div>

    {#if loading}
        <p class="flex items-center justify-center gap-2 px-5 py-10 text-sm text-muted"><Spinner />{$_('creatorCodes.loading')}</p>
    {:else if loadError}
        <div class="px-5 py-4"><Alert tone="danger">{loadError}</Alert></div>
    {:else}
        {#if codesAvailable}
            <div class="flex flex-col gap-4 py-4">
                {#if codesError}
                    <div class="px-5"><Alert tone="danger">{codesError}</Alert></div>
                {/if}
                {#if codesNotice}
                    <div class="px-5"><Alert tone="success">{codesNotice}</Alert></div>
                {/if}

                {#if codes.length === 0}
                    <p class="px-5 text-sm text-muted" data-creator-codes-empty>{$_('creatorCodes.list.empty')}</p>
                {:else}
                    <div class="overflow-x-auto border-y border-line">
                        <table class={tableClass.table}>
                            <thead>
                                <tr>
                                    <th scope="col" class="{tableClass.th} pl-5">{$_('creatorCodes.list.label')}</th>
                                    <th scope="col" class={tableClass.th}>{$_('creatorCodes.list.status')}</th>
                                    <th scope="col" class="{tableClass.th} whitespace-normal!">{$_('creatorCodes.list.uses')} <span class="font-medium">/ {$_('creatorCodes.list.expires')}</span></th>
                                    <th scope="col" class="{tableClass.th} pr-5 text-right">{$_('creatorCodes.list.actions')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {#each codes as code (code.id)}
                                    <tr class={tableClass.tr} data-creator-code={code.id}>
                                        <td class="{tableClass.td} pl-5">
                                            <div class="break-words {code.label ? 'font-semibold' : 'text-muted'}">{code.label || $_('creatorCodes.list.noLabel')}</div>
                                            <!-- The code, known only by its last characters. -->
                                            <code class="font-mono text-xs text-muted" title={$_('creatorCodes.list.code')}>…{code.hint}</code>
                                        </td>
                                        <td class="{tableClass.td} whitespace-nowrap">
                                            <Badge tone={statusTones[code.status] || 'neutral'}>{statusTones[code.status] ? $_(`creatorCodes.status.${code.status}`) : code.status}</Badge>
                                        </td>
                                        <td class={tableClass.td}>
                                            <div class="whitespace-nowrap tabular-nums">{#if code.max_uses === null || code.max_uses === undefined}{code.use_count}{:else}{code.use_count} / {code.max_uses}{/if}</div>
                                            <div class="text-xs text-muted">{code.expires_at ? dateFormat.format(new Date(code.expires_at * 1000)) : $_('creatorCodes.list.noExpiry')}</div>
                                        </td>
                                        <td class="{tableClass.td} pr-5 text-right">
                                            <Button size="sm" variant="ghost" iconOnly title={code.enabled ? $_('creatorCodes.list.disable') : $_('creatorCodes.list.enable')} aria-label={code.enabled ? $_('creatorCodes.list.disable') : $_('creatorCodes.list.enable')} onclick={() => toggleCode(code)} disabled={togglingId === code.id}>
                                                <Icon name={code.enabled ? 'lock' : 'check'} size={15} />
                                            </Button>
                                        </td>
                                    </tr>
                                {/each}
                            </tbody>
                        </table>
                    </div>
                {/if}

                {#if created}
                    <!-- The only moment the code exists in clear: it stays until the admin says it is saved. -->
                    <div class="mx-5 flex flex-col gap-3 rounded-lg border border-line bg-canvas p-4" aria-live="polite" data-new-creator-code>
                        <h3 class="text-sm font-semibold text-ink">
                            {$_('creatorCodes.created.title')}{#if created.label}: {created.label}{/if}
                        </h3>
                        <code class="block rounded-lg border border-line bg-surface px-4 py-3 font-mono text-2xl font-bold tracking-wider break-all text-ink select-all" data-new-creator-code-value>{created.code}</code>
                        <p class="text-sm text-warn"><strong>{$_('creatorCodes.created.warning')}</strong></p>
                        <div class="flex flex-wrap items-center gap-2">
                            <Button onclick={copyCode}>{copied ? $_('creatorCodes.created.copied') : $_('creatorCodes.created.copy')}</Button>
                            <Button variant="ghost" onclick={dismissCode}>{$_('creatorCodes.created.dismiss')}</Button>
                            {#if copyFailed}<span class="text-sm text-danger" role="alert">{$_('creatorCodes.created.copyFailed')}</span>{/if}
                        </div>
                    </div>
                {:else}
                    <form class="flex flex-col gap-3 px-5" onsubmit={createCode} data-new-creator-code-form>
                        <h3 class="text-sm font-semibold text-ink">{$_('creatorCodes.form.title')}</h3>
                        <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <Field id="creator-code-label" label={$_('creatorCodes.form.label')} help={$_('creatorCodes.form.labelHint')}>
                                <input id="creator-code-label" type="text" autocomplete="off" maxlength={LABEL_LIMIT} bind:value={form.label} placeholder={$_('creatorCodes.form.labelPlaceholder')} class={inputClass} />
                            </Field>
                            <Field id="creator-code-expires" label={$_('creatorCodes.form.expires')} help={$_('creatorCodes.form.expiresHint')}>
                                <input id="creator-code-expires" type="date" min={today} bind:value={form.expires} class={inputClass} />
                            </Field>
                            <Field id="creator-code-max-uses" label={$_('creatorCodes.form.maxUses')} help={$_('creatorCodes.form.maxUsesHint')}>
                                <input id="creator-code-max-uses" type="number" min="1" step="1" bind:value={form.maxUses} class={inputClass} />
                            </Field>
                        </div>
                        <div>
                            <Button type="submit" disabled={creating}>{creating ? $_('creatorCodes.form.creating') : $_('creatorCodes.form.create')}</Button>
                        </div>
                    </form>
                {/if}
            </div>
        {:else}
            <p class="px-5 py-4 text-sm text-muted" data-creator-codes-system>{$_('creatorCodes.text.systemNote')}</p>
        {/if}

        <form class="flex flex-col gap-3 border-t border-line px-5 py-4" onsubmit={submitText} data-creator-codes-text>
            <div>
                <h3 class="text-sm font-bold text-ink">{$_('creatorCodes.text.title')}</h3>
                <p class="mt-1 text-sm text-muted">{$_('creatorCodes.text.intro')}</p>
            </div>

            {#if textError}
                <Alert tone="danger">{textError}</Alert>
            {/if}
            {#if textNotice}
                <Alert tone="success">{textNotice}</Alert>
            {/if}

            {#if !pageText}
                <div class="rounded-lg bg-canvas px-4 py-3" data-creator-codes-default-text>
                    <p class="text-xs font-semibold text-muted">{$_('creatorCodes.text.usingDefault')}</p>
                    <p class="mt-1 text-sm whitespace-pre-line text-ink">{effectiveText}</p>
                </div>
            {/if}

            <div class="flex flex-col gap-1.5">
                <label for="creator-codes-page-text" class="text-sm font-semibold text-ink">{$_('creatorCodes.text.label')}</label>
                <textarea id="creator-codes-page-text" rows="6" maxlength={textLimit} bind:value={draft} aria-describedby="creator-codes-page-text-counter" class={inputClass}></textarea>
                <p id="creator-codes-page-text-counter" class="text-right text-xs tabular-nums {overLimit ? 'font-semibold text-danger' : 'text-muted'}">{$_('creatorCodes.text.counter', { values: { count: draft.length, limit: textLimit } })}</p>
            </div>

            <div class="flex flex-wrap items-center gap-2">
                <Button type="submit" disabled={!textChanged || overLimit || savingText}>
                    {savingText ? $_('creatorCodes.text.saving') : $_('creatorCodes.text.save')}
                </Button>
                {#if pageText}
                    <Button variant="ghost" onclick={() => { confirmRestore = true; }} disabled={savingText}>{$_('creatorCodes.text.restore')}</Button>
                {/if}
            </div>
        </form>
    {/if}
</section>

<ConfirmationModal
    bind:isOpen={confirmRestore}
    isLoading={savingText}
    title={$_('creatorCodes.text.restore')}
    message={$_('creatorCodes.text.restoreConfirm')}
    confirmText={$_('creatorCodes.text.restore')}
    variant="warning"
    onconfirm={() => saveText('')}
    oncancel={() => { confirmRestore = false; }}
/>
