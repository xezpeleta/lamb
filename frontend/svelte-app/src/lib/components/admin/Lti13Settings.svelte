<script>
    import { onMount } from 'svelte';
    import { getApiUrl, getLambApiUrl } from '$lib/config';
    import { Alert, Badge, Button, CopyField, Field, Icon, inputClass, tableClass } from '$lib/ui';
    const checkClass = 'h-4 w-4 rounded border-line text-accent focus:ring-accent';

    let registrations = $state([]);
    let organizations = $state([]);
    let info = $state(null);
    let error = $state('');
    let message = $state('');
    let busy = $state(false);
    let editing = $state(null);
    const empty = () => ({ name: '', issuer: '', client_id: '', authorization_url: '', token_url: '', jwks_url: '',
        deployment_ids: '', organization_ids: [], service_origins: '', enabled: true, installation: '' });
    let form = $state(empty());

    async function call(url, options = {}) {
        const response = await fetch(url, { ...options, headers: {
            'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('userToken')}`,
            ...(options.headers || {})
        }});
        const data = await response.json();
        if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Check the registration values.');
        return data;
    }
    const endpoint = path => getLambApiUrl(`/lamb/v1/lti/${path}`);
    const lines = value => value.split(/\r?\n/).map(v => v.trim()).filter(Boolean);

    async function refresh() {
        const [rows, orgs] = await Promise.all([call(endpoint('registrations')), call(getApiUrl('/admin/organizations/list'))]);
        registrations = rows;
        organizations = orgs.data || [];
        try { info = await call(endpoint('registration-info')); }
        catch (e) { error = e.message; }
    }
    onMount(async () => { try { await refresh(); } catch (e) { error = e.message; } });

    function edit(row) {
        editing = row.id;
        form = { name: row.name, issuer: row.issuer, client_id: row.client_id,
            authorization_url: row.authorization_url, token_url: row.token_url, jwks_url: row.jwks_url,
            deployment_ids: row.deployment_ids.join('\n'), organization_ids: [...row.organization_ids],
            service_origins: row.service_origins.join('\n'), enabled: row.enabled,
            installation: row.installation_declared ? row.installation : '' };
        error = ''; message = '';
    }
    function reset() { editing = null; form = empty(); error = ''; message = ''; }
    async function save(event) {
        event.preventDefault(); busy = true; error = ''; message = '';
        try {
            if (!form.organization_ids.length) throw new Error('Choose at least one allowed organization.');
            const data = { ...form, deployment_ids: lines(form.deployment_ids),
                organization_ids: form.organization_ids.map(Number), service_origins: lines(form.service_origins) };
            await call(endpoint(`registrations${editing ? `/${editing}` : ''}`), {
                method: editing ? 'PUT' : 'POST', body: JSON.stringify(data)
            });
            await refresh(); editing = null; form = empty(); message = 'LTI 1.3 registration saved.';
        } catch (e) { error = e.message; }
        finally { busy = false; }
    }
    async function rotate() {
        busy = true; error = ''; message = '';
        try { await call(endpoint('keys/rotate'), { method: 'POST' }); message = 'Signing key rotated. The previous public key remains available for 24 hours.'; }
        catch (e) { error = e.message; }
        finally { busy = false; }
    }
</script>
<section class="flex max-w-3xl flex-col gap-5" aria-labelledby="lti13-title">
    <div>
        <h2 id="lti13-title" class="text-base font-bold text-ink">LTI 1.3 platform registrations</h2>
        <p class="mt-1 text-sm text-muted">Connect the unified activity tool to an LMS using LTI 1.3. An LMS is the same installation on LTI 1.1 and on LTI 1.3: its teachers, students and activities keep working when the LMS changes version. Grade return uses the LMS grade column and AGS score permission.</p>
    </div>
    {#if error}<Alert tone="danger">{error}</Alert>{/if}
    {#if message}<Alert tone="success">{message}</Alert>{/if}

    {#if info}
        <div class="flex flex-col gap-3 rounded-xl border border-line bg-surface px-5 py-4">
            <h3 class="text-sm font-bold text-ink">Enter these tool values in your LMS</h3>
            {#each [['Login initiation URL', info.login_url], ['Launch and redirect URL', info.launch_url], ['Public keyset URL', info.jwks_url]] as entry (entry[0])}
                <CopyField label={entry[0]} value={entry[1]} />
            {/each}
            <p class="text-xs text-muted">Manual registration; core resource launches and AGS grade return. Content selection, roster access and dynamic registration are not included.</p>
            <p class="text-xs text-muted">The same tool opens the organization's LAMB Creator or one published assistant when the activity in the LMS has custom parameters: <code class="font-mono text-ink">lamb_tool=creator</code> and <code class="font-mono text-ink">organization=</code> the organization's short name, or <code class="font-mono text-ink">lamb_tool=assistant</code> and <code class="font-mono text-ink">assistant=</code> the LTI key shown when the assistant was published. The organization must be listed below.</p>
        </div>
    {/if}

    <div class={tableClass.wrap}>
        <table class={tableClass.table}>
            <thead><tr><th scope="col" class={tableClass.th}>Platform</th><th scope="col" class="{tableClass.th} hidden sm:table-cell">Client ID</th><th scope="col" class={tableClass.th}>Status</th><th scope="col" class="{tableClass.th} text-right">Action</th></tr></thead>
            <tbody>
                {#each registrations as row (row.id)}
                    <tr class={tableClass.tr}>
                        <td class={tableClass.td}>
                            <div class="font-semibold">{row.name}</div>
                            <div class="text-xs break-all text-muted">{row.issuer}</div>
                            <div class="text-xs break-all text-muted">{row.installation ? `Installation: ${row.installation}${row.installation_declared ? ' (declared)' : ''}` : 'Installation: recorded on the first launch'}</div>
                            <!-- The client ID has its own column on wider screens. -->
                            <div class="text-xs break-all text-muted sm:hidden">Client ID: <span class="font-mono">{row.client_id}</span></div>
                        </td>
                        <td class="{tableClass.td} hidden font-mono text-xs break-all sm:table-cell">{row.client_id}</td>
                        <td class="{tableClass.td} whitespace-nowrap"><Badge tone={row.enabled ? 'success' : 'neutral'} dot>{row.enabled ? 'Enabled' : 'Disabled'}</Badge></td>
                        <td class="{tableClass.td} text-right"><Button size="sm" variant="ghost" iconOnly title="Edit" aria-label="Edit" onclick={() => edit(row)}><Icon name="edit" size={15} /></Button></td>
                    </tr>
                {:else}
                    <tr class="border-t border-line"><td colspan="4" class="px-4 py-8 text-center text-sm text-muted">No LTI 1.3 platforms registered.</td></tr>
                {/each}
            </tbody>
        </table>
    </div>

    <form class="flex flex-col gap-4 rounded-xl border border-line bg-surface px-5 py-4" onsubmit={save}>
        <div>
            <h3 class="text-sm font-bold text-ink">{editing ? 'Edit registration' : 'Add a platform'}</h3>
            {#if editing}<p class="mt-1 text-sm text-muted">Saving invalidates LAMB activity-page sessions for this registration. Users can launch again from the LMS. Existing chat sessions and issued API keys have separate access controls.</p>{/if}
        </div>
        <div class="grid gap-4 md:grid-cols-2">
            <Field id="lti13-name" label="Name"><input id="lti13-name" required maxlength="200" class={inputClass} bind:value={form.name} /></Field>
            <Field id="lti13-client-id" label="Client ID"><input id="lti13-client-id" required readonly={!!editing} class="{inputClass} read-only:bg-sunken read-only:text-muted" bind:value={form.client_id} /></Field>
            <Field id="lti13-issuer" label="Platform issuer" class="md:col-span-2"><input id="lti13-issuer" required type="url" readonly={!!editing} placeholder="https://moodle.example.edu" class="{inputClass} read-only:bg-sunken read-only:text-muted" bind:value={form.issuer} /></Field>
            <Field id="lti13-authorization-url" label="Authorization URL"><input id="lti13-authorization-url" required type="url" class={inputClass} bind:value={form.authorization_url} /></Field>
            <Field id="lti13-token-url" label="Token URL"><input id="lti13-token-url" required type="url" class={inputClass} bind:value={form.token_url} /></Field>
            <Field id="lti13-jwks-url" label="Platform public keyset URL" class="md:col-span-2"><input id="lti13-jwks-url" required type="url" class={inputClass} bind:value={form.jwks_url} /></Field>
            <Field id="lti13-deployment-ids" label="Deployment IDs, one per line"><textarea id="lti13-deployment-ids" required rows="3" class={inputClass} bind:value={form.deployment_ids}></textarea></Field>
            <Field id="lti13-service-origins" label="Allowed grade-service origins, one per line"><textarea id="lti13-service-origins" required rows="3" placeholder="https://moodle.example.edu" class={inputClass} bind:value={form.service_origins}></textarea></Field>
            <Field id="lti13-installation" label="LMS installation (optional)" class="md:col-span-2" help="What the LMS calls itself on LTI 1.1; for Moodle, its host name. Leave it empty and LAMB records it on the first launch. Fill it in when this LMS used LAMB on LTI 1.1 before LAMB 0.9, so that its earlier activities are found.">
                <input id="lti13-installation" maxlength="255" placeholder="moodle.example.edu" class={inputClass} bind:value={form.installation} />
            </Field>
        </div>
        <fieldset>
            <legend class="text-sm font-semibold text-ink">Organizations this platform may use</legend>
            <div class="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                {#each organizations as org (org.id)}
                    <label class="flex items-center gap-2 text-sm text-ink"><input type="checkbox" value={Number(org.id)} bind:group={form.organization_ids} class={checkClass} /> {org.name} ({org.slug})</label>
                {/each}
            </div>
        </fieldset>
        <label class="flex items-center gap-2 text-sm text-ink"><input type="checkbox" bind:checked={form.enabled} class={checkClass} /> Enabled</label>
        <div class="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>Save LTI 1.3 registration</Button>
            {#if editing}<Button variant="ghost" onclick={reset}>Cancel edit</Button>{/if}
        </div>
    </form>

    <details class="rounded-xl border border-line bg-surface">
        <summary class="cursor-pointer px-5 py-3 text-sm font-semibold text-ink">Signing key rotation</summary>
        <div class="flex flex-col items-start gap-3 border-t border-line px-5 py-4">
            <p class="text-sm text-muted">LMS platforms fetch the public keyset URL above. Keep the persistent key directory with your database backups. Rotation retains the previous public key for 24 hours.</p>
            <Button disabled={busy} onclick={rotate}>Rotate signing key</Button>
        </div>
    </details>
</section>
