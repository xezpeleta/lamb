<script>
    import { onMount } from 'svelte';
    import { locale } from '$lib/i18n';
    import { moodleStatus, moodleConnectionSummary, prepareMoodleQrCommand, connectMoodle, disconnectMoodle, setApprovalPreferences } from '$lib/services/moodleService';
    import { clearWorkspaceDirty } from '$lib/services/frontendManage';
    import { qrCommandText } from '$lib/utils/moodleQrCommandText';
    import { moodleConnectionText, courseGroups } from '$lib/utils/moodleConnectionText';
    import { Alert, Badge, Button, Field, Icon, Spinner, inputClass } from '$lib/ui';
    let status = $state(null);
    let summary = $state(null);
    let summaryLoading = $state(false);
    let summaryError = $state(false);
    let requestVersion = 0;
    let platform = $state('macos');
    let localCommand = $state('');
    let commandNotice = $state('');
    let credential = $state('');
    let qrImage = $state(null);
    let qrInput = $state(null);
    let busy = $state(false);
    let error = $state('');
    let notice = $state('');
    let savingPreferences = $state(false);
    let preferenceNotice = $state('');
    let preferenceError = $state('');
    const text = $derived(moodleConnectionText($locale));
    const qrText = $derived(qrCommandText($locale));
    const groups = $derived(courseGroups(summary?.courses));
    const connection = $derived(summary?.connection || status?.connection);
    const release = $derived(summary?.release || connection?.release);
    function siteLabel(url) {
        try { const parsed = new URL(url); return parsed.host + parsed.pathname.replace(/\/$/, ''); }
        catch { return url || ''; }
    }
    async function loadSummary() {
        const version = ++requestVersion;
        summaryLoading = true; summaryError = false;
        try {
            const result = await moodleConnectionSummary();
            if (version === requestVersion) summary = result;
        } catch {
            if (version === requestVersion) summaryError = true;
        } finally {
            if (version === requestVersion) summaryLoading = false;
        }
    }
    onMount(() => {
        let mounted = true;
        const os = navigator.userAgent;
        platform = /Windows/i.test(os) ? 'windows' : /Linux/i.test(os) ? 'linux' : 'macos';
        moodleStatus().then(result => {
            if (!mounted) return;
            status = result;
            if (status.connected) loadSummary();
        }).catch(e => { if (mounted) error = e.message; });
        return () => { mounted = false; requestVersion++; };
    });
    async function saveAdvanced(event) {
        const input = event.currentTarget;
        const prior = status.approval_preferences?.advanced_mode === true;
        savingPreferences = true; preferenceError = ''; preferenceNotice = '';
        try {
            status.approval_preferences = await setApprovalPreferences(input.checked);
            preferenceNotice = text.saved;
        } catch (e) { input.checked = prior; preferenceError = e.message; }
        finally { savingPreferences = false; }
    }
    async function connect(work, form) {
        busy = true; error = ''; notice = '';
        try {
            const result = await work();
            clearWorkspaceDirty(form);
            credential = ''; summary = null; localCommand = ''; commandNotice = ''; qrImage = null;
            status = {...status, ...result};
            if (status.connected) loadSummary();
        } catch (e) { error = e.message; }
        finally { busy = false; }
    }
    async function prepare(form) {
        if (!qrImage) return;
        busy = true; error = ''; localCommand = ''; commandNotice = '';
        try {
            const result = await prepareMoodleQrCommand(qrImage, platform);
            localCommand = result.command;
            clearWorkspaceDirty(form);
        } catch (e) { error = e.message; }
        finally { busy = false; }
    }
    async function copyCommand() {
        try { await navigator.clipboard.writeText(localCommand); commandNotice = qrText.copied; }
        catch { commandNotice = qrText.manualCopy; }
    }
    async function disconnect() {
        busy = true; error = ''; notice = '';
        try {
            await disconnectMoodle();
            requestVersion++;
            summary = null; summaryLoading = false; summaryError = false;
            status = {...status, connected: false, connection: null};
            credential = ''; qrImage = null; localCommand = ''; commandNotice = '';
            notice = text.disconnected;
        } catch (e) { error = e.message; }
        finally { busy = false; }
    }
</script>
<div class="flex flex-col gap-5">
    {#if status}<p class="text-sm text-muted">{status.connected ? text.connectedIntro : text.disconnectedIntro}</p>{/if}
    {#if error}<Alert tone="danger" class="[overflow-wrap:anywhere]">{error}</Alert>{/if}
    {#if notice}<Alert tone="success">{notice}</Alert>{/if}
    {#if status}
        {#if status.connection}
            <section class="rounded-xl border border-line bg-surface flex flex-col items-start gap-3 px-5 py-4" aria-label={text.title}>
                {#if status.connected}<Badge tone="success" dot>{text.connected}</Badge>{:else}<Badge tone="warn" dot>{text.inactive}</Badge>{/if}
                <div class="min-w-0">
                    <h2 class="text-lg font-bold text-ink [overflow-wrap:anywhere]">{siteLabel(connection.base_url)}</h2>
                    <p class="text-sm text-muted">{release ? `Moodle ${release}` : text.versionUnknown}</p>
                </div>
                <p class="text-sm text-ink">{status.connected ? text.account : text.storedAccount} <strong class="font-semibold">{connection.username}</strong>.</p>
                {#if !status.connected}<p class="text-sm text-muted">{text.inactiveHelp}</p>{/if}
                <Button disabled={busy} onclick={disconnect}>{text.disconnect}</Button>
            </section>
            {#if status.connected}
                <section class="flex flex-col gap-3" aria-labelledby="moodle-course-heading">
                    <div class="flex flex-wrap items-baseline justify-between gap-3 px-1">
                        <h2 id="moodle-course-heading" class="text-sm font-bold text-ink">{text.courses}</h2>
                        {#if summary}<span class="text-xs text-muted tabular-nums">{text.courseCount(summary.courses.length)}</span>{/if}
                    </div>
                    {#if summaryLoading}<p role="status" class="flex items-center gap-2 text-sm text-muted"><Spinner />{text.loadingCourses}</p>{/if}
                    {#if summaryError}
                        <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
                            <p role="alert">{text.coursesError}</p>
                            <Button size="sm" onclick={loadSummary}>{text.retry}</Button>
                        </div>
                    {/if}
                    {#if summary}
                        {#if summary.courses.length === 0}<p class="text-sm text-muted">{text.noCourses}</p>
                        {:else}
                            <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
                                {#each ['teacher', 'student', ...(groups.other.length ? ['other'] : [])] as role}
                                    <section class="rounded-xl border border-line bg-surface min-w-0 [overflow-wrap:anywhere] {role === 'other' ? 'md:col-span-2' : ''}" aria-label={text[role]}>
                                        <h3 class="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-4 pb-3 text-sm font-bold text-ink">{text[role]} <span class="text-xs font-normal text-muted tabular-nums">{text.courseCount(groups[role].length)}</span></h3>
                                        <ul class="border-t border-line">
                                            {#each groups[role] as course (course.id)}
                                                <li class="flex flex-col border-b border-line px-5 py-2.5 text-sm last:border-b-0">
                                                    <span class="font-medium text-ink">{course.fullname}</span>
                                                    <span class="text-xs text-muted">{course.shortname}</span>
                                                    {#if role === 'other'}<span class="text-xs text-muted">{course.my_roles_status !== 'available' ? text.unknownRole : course.my_roles?.length ? course.my_roles.map(r => r.name || r.shortname).join(', ') : text.noRole}</span>{/if}
                                                </li>
                                            {:else}<li class="px-5 py-3 text-sm text-muted">{role === 'teacher' ? text.noTeacher : text.noStudent}</li>{/each}
                                        </ul>
                                    </section>
                                {/each}
                            </div>
                        {/if}
                    {/if}
                </section>
            {/if}
        {:else if status.settings.enabled}
            <section class="rounded-xl border border-line bg-surface flex max-w-3xl flex-col gap-5 px-5 py-4" aria-label={text.connect}>
                <div class="flex flex-col gap-2">
                    <h2 class="text-sm font-bold text-ink [overflow-wrap:anywhere]">{text.connectTo} {siteLabel(status.settings.base_url)}</h2>
                    <p class="text-sm text-muted">{text.qrIntro}</p>
                    <ol class="flex list-decimal flex-col gap-1 pl-5 text-sm text-ink">{#each text.steps as step}<li>{step}</li>{/each}</ol>
                </div>
                <form class="flex flex-col gap-4" data-aac-edit-form onsubmit={e => {
                    e.preventDefault();
                    if (!qrImage) return;
                    if (qrImage.size > 5 * 1024 * 1024) { error = text.imageTooLarge; return; }
                    prepare(e.currentTarget);
                }}>
                    <Field id="moodle-qr-image" label={text.qrLabel} help={text.formats}>
                        <input id="moodle-qr-image" bind:this={qrInput} type="file" accept="image/png,image/jpeg,image/webp" disabled={busy}
                            class="block w-full max-w-full rounded-lg border border-dashed border-line bg-canvas p-3 text-sm text-ink file:mr-3 file:cursor-pointer file:rounded-md file:border file:border-solid file:border-line file:bg-surface file:px-2.5 file:py-1 file:text-sm file:font-semibold file:text-ink disabled:opacity-50"
                            onchange={e => { qrImage = e.currentTarget.files?.[0] || null; localCommand = ''; commandNotice = ''; error = ''; }} />
                    </Field>
                    <Field id="moodle-platform" label={qrText.platform} class="max-w-xs">
                        <select id="moodle-platform" class={inputClass} bind:value={platform} disabled={busy} onchange={() => {localCommand = ''; commandNotice = '';}}><option value="macos">macOS</option><option value="windows">Windows (PowerShell)</option><option value="linux">Linux</option></select>
                    </Field>
                    <div><Button type="submit" disabled={busy || !qrImage}>{busy ? qrText.preparing : qrText.prepare}</Button></div>
                </form>
                {#if localCommand}
                    <section class="flex flex-col gap-2 border-t border-line pt-5 [overflow-wrap:anywhere]" aria-label={qrText.run}>
                        <h3 class="text-sm font-bold text-ink">{qrText.run}</h3>
                        <p class="text-sm text-ink">{qrText.help}</p>
                        <p class="text-sm text-muted">{platform === 'windows' ? qrText.windowsHelp : platform === 'linux' ? qrText.linuxHelp : qrText.macHelp}</p>
                        <Field id="moodle-local-command" label={qrText.command}>
                            <textarea id="moodle-local-command" class="{inputClass} resize-y font-mono text-xs" readonly value={localCommand} rows="7" spellcheck="false"></textarea>
                        </Field>
                        <div><Button onclick={copyCommand}><Icon name="copy" size={16} />{qrText.copy}</Button></div>
                        {#if commandNotice}<p role="status" class="text-sm text-muted">{commandNotice}</p>{/if}
                        <p class="text-xs text-muted">{qrText.private}</p>
                    </section>
                {/if}
                <form class="flex flex-col gap-3 border-t border-line pt-5" data-aac-edit-form onsubmit={e => { e.preventDefault(); connect(() => connectMoodle({token: credential.trim()}), e.currentTarget); }}>
                    <h3 class="text-sm font-bold text-ink">{qrText.paste}</h3>
                    <Field id="moodle-token" label={text.token} help={qrText.tokenHelp}>
                        <input id="moodle-token" class={inputClass} type="password" autocomplete="off" spellcheck="false" bind:value={credential} required disabled={busy} />
                    </Field>
                    <div><Button variant="primary" type="submit" disabled={busy || !credential.trim()}>{busy ? text.connecting : text.connect}</Button></div>
                </form>
            </section>
        {:else}<Alert>{text.disabled}</Alert>{/if}
        <section class="flex flex-col gap-2 border-t border-line pt-5" aria-label={text.advanced}>
            <label class="flex cursor-pointer items-start gap-3">
                <input type="checkbox" class="mt-0.5 rounded border-line text-accent focus:ring-accent" checked={status.approval_preferences?.advanced_mode === true} disabled={savingPreferences}
                    onchange={saveAdvanced} aria-labelledby="moodle-advanced-label" aria-describedby="moodle-advanced-help" />
                <span class="flex min-w-0 flex-col gap-0.5">
                    <strong id="moodle-advanced-label" class="text-sm font-semibold text-ink">{text.advanced}</strong>
                    <span class="max-w-prose text-xs text-muted" id="moodle-advanced-help">{text.advancedHelp}</span>
                </span>
            </label>
            {#if preferenceNotice}<p role="status" class="text-sm text-success">{preferenceNotice}</p>{/if}
            {#if preferenceError}<p role="alert" class="text-sm text-danger">{preferenceError}</p>{/if}
        </section>
    {:else if !error}<p role="status" class="flex items-center justify-center gap-2 py-6 text-sm text-muted"><Spinner />{text.loading}</p>{/if}
</div>
