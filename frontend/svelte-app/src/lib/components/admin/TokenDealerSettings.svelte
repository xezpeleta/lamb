<script>
    import { onMount } from 'svelte';
    import { getTokenDealerSettings, saveTokenDealerSettings, getTokenDealerUsage } from '$lib/services/tokenDealerService';
    import { Alert, Badge, Button, Card, Field, inputClass, tableClass } from '$lib/ui';
    const checkClass = 'h-4 w-4 rounded border-line text-accent focus:ring-accent';
    let {org = null} = $props();
    let status = $state(null), usage = $state(null);
    let form = $state({enabled:false, policy:'per_student', teacher_allowance_tokens:'', models:[], slot_minutes:10, timezone:'UTC'});
    let exceptions = $state([]);
    let infra = $state({proxy_url:'', public_url:'', proxy_admin_key:''});
    let busy = $state(false), error = $state(''), notice = $state('');
    const POLICIES = [
        {value:'pool', label:'Shared pool per activity', help:'The teacher gives each activity one pot of tokens that all its students share.'},
        {value:'per_student', label:'Allowance per student', help:'Each student gets their own limit per time slot and/or in total. No shared pot.'},
        {value:'both', label:'Both', help:'A shared pool caps the activity, and each student also has a personal limit, so a few heavy users cannot drain the pool.'}
    ];
    // Existing activities keep their own models, slot window and time zone; the policy is checked
    // on their next save (Marc, 2026-10-16: fine, but the org admin is told).
    let existingActivities = $derived((usage?.teachers || []).reduce((n, t) => n + t.activities.length, 0));
    const fmt = n => (n === null || n === undefined) ? 'no limit' : Number(n).toLocaleString('en-US');
    function fill(s) {
        status = s;
        const v = s.settings;
        form = {enabled:v.enabled, policy:v.policy, teacher_allowance_tokens:v.teacher_allowance_tokens ?? '',
                models:[...v.models], slot_minutes:v.slot_minutes, timezone:v.timezone};
        exceptions = Object.entries(v.teacher_allowances).map(([email, tokens]) => ({email, tokens}));
        infra = {proxy_url:v.proxy_url || '', public_url:v.public_url || '', proxy_admin_key:''};
    }
    async function load() {
        fill(await getTokenDealerSettings(org));
        usage = await getTokenDealerUsage(org).catch(() => null);
    }
    onMount(() => {load().catch(e => error = e.message);});
    let modelChoices = $derived([...new Set([...(status?.proxy_models || []), ...form.models])].sort());
    function toggleModel(m) {
        form.models = form.models.includes(m) ? form.models.filter(x => x !== m) : [...form.models, m];
    }
    async function save(event) {
        event.preventDefault(); busy = true; error = ''; notice = '';
        const body = {...form, teacher_allowance_tokens: form.teacher_allowance_tokens === '' ? null : Number(form.teacher_allowance_tokens),
            slot_minutes:Number(form.slot_minutes),
            teacher_allowances:Object.fromEntries(exceptions.filter(x => x.email.trim()).map(x => [x.email.trim(), Number(x.tokens)]))};
        if (status.settings.can_edit_infrastructure) Object.assign(body, infra);
        try {
            const pinned = status.settings.can_edit_infrastructure &&
                Object.entries(status.settings.infrastructure_from_environment || {}).some(([k, fromEnv]) => fromEnv && k !== 'proxy_admin_key' && infra[k]);
            fill(await saveTokenDealerSettings(body, org));
            notice = 'LLM access settings saved.' +
                (existingActivities ? ` New activities follow them at once. The ${existingActivities} existing ${existingActivities === 1 ? 'activity keeps its' : 'activities keep their'} models, slot length and time zone, and ${existingActivities === 1 ? 'is' : 'are'} checked against the new policy, only when ${existingActivities === 1 ? 'its' : 'their'} teacher saves ${existingActivities === 1 ? 'it' : 'them'} again.` : '') +
                (pinned ? ' The proxy addresses are now stored in this organization: it no longer follows the deployment\'s defaults. Clear a field and save to go back to the default.' : '');
        } catch (e) { error = e.message; } finally { busy = false; }
    }
</script>
{#snippet activityLines(/** @type {any} */ t)}
    {#each t.activities as a}<div>{a.name}{a.course ? ` · ${a.course}` : ''}: {a.students} students, {fmt(a.used)} used{a.refused ? `, ${a.refused} refused` : ''}{a.override !== 'auto' ? ` (${a.override})` : ''}</div>{/each}
{/snippet}
<section aria-label="Organization LLM access settings" data-testid="token-dealer-settings" class="flex flex-col gap-5">
    {#if error}<Alert tone="danger">{error}</Alert>{/if}
    {#if notice}<Alert tone="success">{notice}</Alert>{/if}
    {#if status}
        <Card title="LLM access" class="max-w-3xl">
            <p class="-mt-2 mb-4 text-sm text-muted">Teachers can add an <strong class="text-ink">LLM access</strong> activity to their course. Each student of that activity gets a personal API key for the organization's models, with token limits and a timetable set by the teacher inside the rules below.</p>
            <dl class="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_minmax(0,1fr)]">
                <dt class="font-semibold text-muted">Proxy</dt>
                <dd data-testid="proxy-status" class="text-ink">{status.settings.proxy_configured ? `connected, ${status.proxy_status}` : 'not connected (ask the system administrator)'}</dd>
                <dt class="font-semibold text-muted">Address for students</dt>
                <dd class="break-all text-ink">{status.settings.public_url || 'not set'}{#if status.settings.public_url} <span class="text-xs text-muted">({status.settings.public_url_from_environment ? "the deployment's default" : "this organization's own setting, set by the system administrator"})</span>{/if}</dd>
                <dt class="font-semibold text-muted">Models the proxy serves</dt>
                <dd class="text-ink">{status.proxy_models ? status.proxy_models.join(', ') || 'none' : 'unknown'}</dd>
            </dl>
        </Card>

        <form class="flex max-w-3xl flex-col gap-5" onsubmit={save}>
            {#if status.settings.can_edit_infrastructure}
                <Card title="Proxy connection">
                    {#snippet aside()}<Badge>system administrator</Badge>{/snippet}
                    <p class="-mt-2 mb-4 text-sm text-muted">Where LAMB creates the students' keys. Leave a field empty to use the deployment's default. The fields show the addresses in effect; saving stores what they hold in this organization, which then stops following the deployment's defaults. To keep a default, clear its field before saving.</p>
                    <div class="flex flex-col gap-4">
                        <Field id="td-proxy-url" label="Proxy admin URL"><input id="td-proxy-url" name="proxy_url" bind:value={infra.proxy_url} placeholder="http://litellm:4000" disabled={busy} class={inputClass} /></Field>
                        <Field id="td-public-url" label="Public URL for students"><input id="td-public-url" name="public_url" bind:value={infra.public_url} placeholder="https://llm.example.edu/v1" disabled={busy} class={inputClass} /></Field>
                        <Field id="td-proxy-admin-key" label="Proxy admin key"><input id="td-proxy-admin-key" name="proxy_admin_key" type="password" autocomplete="new-password" bind:value={infra.proxy_admin_key}
                            placeholder={status.settings.proxy_admin_key_set ? 'set; leave empty to keep it' : 'not set'} disabled={busy} class={inputClass} /></Field>
                    </div>
                </Card>
            {/if}

            <Card title="Policy">
                <div class="flex flex-col gap-5">
                    <label class="flex items-center gap-2 text-sm text-ink"><input type="checkbox" name="enabled" bind:checked={form.enabled} disabled={busy} class={checkClass} /> Teachers may create LLM access activities</label>

                    <fieldset>
                        <legend class="text-sm font-semibold text-ink">How tokens are limited</legend>
                        <div class="mt-2 flex flex-col gap-2.5">
                            {#each POLICIES as p (p.value)}
                                <label class="flex items-start gap-2 text-sm text-ink"><input type="radio" name="policy" value={p.value} bind:group={form.policy} disabled={busy} class="mt-0.5 h-4 w-4 border-line text-accent focus:ring-accent" />
                                    <span><strong class="font-semibold">{p.label}</strong><br /><span class="text-xs text-muted">{p.help}</span></span></label>
                            {/each}
                        </div>
                    </fieldset>

                    <Field id="td-teacher-allowance" label="Default allowance per teacher (tokens)" help="What one teacher may hand out across all their activities: pools, plus each student's total.">
                        <input id="td-teacher-allowance" name="teacher_allowance_tokens" type="number" min="0" step="1000" bind:value={form.teacher_allowance_tokens} placeholder="empty = no limit" disabled={busy} class={inputClass} />
                    </Field>

                    <div class="flex flex-col gap-2">
                        <span class="text-sm font-semibold text-ink">Exceptions for individual teachers</span>
                        {#each exceptions as row, i}
                            <div class="grid grid-cols-1 items-center gap-2 sm:grid-cols-[2fr_1fr_auto]">
                                <input aria-label="Teacher email" type="email" bind:value={row.email} placeholder="teacher@example.edu" disabled={busy} class={inputClass} />
                                <input aria-label="Tokens" type="number" min="0" step="1000" bind:value={row.tokens} disabled={busy} class={inputClass} />
                                <Button variant="ghost" onclick={() => exceptions = exceptions.filter((_, j) => j !== i)}>Remove</Button>
                            </div>
                        {/each}
                        <div><Button size="sm" onclick={() => exceptions = [...exceptions, {email:'', tokens:0}]} disabled={busy}>Add exception</Button></div>
                    </div>

                    <fieldset>
                        <legend class="text-sm font-semibold text-ink">Models teachers may offer</legend>
                        <div class="mt-2 flex flex-col gap-2">
                            {#each modelChoices as m (m)}
                                <label class="flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={form.models.includes(m)} onchange={() => toggleModel(m)} disabled={busy} class={checkClass} /> {m}</label>
                            {:else}<p class="text-xs text-muted">The proxy lists no models yet.</p>{/each}
                        </div>
                    </fieldset>

                    <div class="grid gap-4 sm:grid-cols-2">
                        <Field id="td-slot-minutes" label="Time slot" help="Per-student slot limits refill at the start of each slot.">
                            <select id="td-slot-minutes" name="slot_minutes" bind:value={form.slot_minutes} disabled={busy} class={inputClass}>
                                {#each [5, 10, 15, 20, 30, 60] as m (m)}<option value={m}>{m} minutes</option>{/each}</select>
                        </Field>
                        <Field id="td-timezone" label="Time zone of timetables"><input id="td-timezone" name="timezone" bind:value={form.timezone} placeholder="Europe/Madrid" disabled={busy} class={inputClass} /></Field>
                    </div>

                    {#if existingActivities}<p class="text-xs text-muted" data-testid="existing-activities-note">Changes apply to new activities at once. The {existingActivities} existing {existingActivities === 1 ? 'activity keeps its' : 'activities keep their'} models, slot length and time zone until {existingActivities === 1 ? 'its' : 'their'} teacher saves {existingActivities === 1 ? 'it' : 'them'} again; the new policy is checked at that save.</p>{/if}
                    <div><Button type="submit" disabled={busy}>Save LLM access settings</Button></div>
                </div>
            </Card>
        </form>

        {#if usage}
            <div class="flex flex-col gap-3" data-testid="token-dealer-usage">
                <h2 class="text-base font-bold text-ink">Use by teacher</h2>
                {#if usage.teachers.length === 0}<p class="text-sm text-muted">No LLM access activities yet.</p>{:else}
                <div class={tableClass.wrap}>
                    <table class={tableClass.table}>
                        <thead><tr><th scope="col" class={tableClass.th}>Teacher</th><th scope="col" class="{tableClass.th} text-right whitespace-normal!">Used <span class="font-medium">/ Committed / Allowance</span></th><th scope="col" class="{tableClass.th} hidden sm:table-cell">Activities</th></tr></thead>
                        <tbody>{#each usage.teachers as t (t.email)}
                            <tr class={tableClass.tr}>
                                <td class="{tableClass.td} align-top">
                                    <div class="break-words">{t.name}</div>
                                    <div class="text-xs [overflow-wrap:anywhere] text-muted">{t.email}</div>
                                    <!-- The activities have their own column on wider screens. -->
                                    <div class="mt-1 text-xs [overflow-wrap:anywhere] text-muted sm:hidden">{@render activityLines(t)}</div>
                                </td>
                                <td class="{tableClass.td} text-right align-top whitespace-nowrap tabular-nums">
                                    <div>{fmt(t.used)}</div>
                                    <div class="text-xs text-muted">Committed {fmt(t.allocated)}</div>
                                    <div class="text-xs text-muted">Allowance {fmt(t.allowance)}</div>
                                </td>
                                <td class="{tableClass.td} hidden align-top text-xs [overflow-wrap:anywhere] text-muted sm:table-cell">{@render activityLines(t)}</td>
                            </tr>
                        {/each}</tbody></table>
                </div>
                <p class="text-xs text-muted">Committed = pools plus each student's total allowance. Used = tokens counted by the proxy, refreshed about every 20 seconds.</p>
                {/if}
            </div>
        {/if}
    {/if}
</section>
