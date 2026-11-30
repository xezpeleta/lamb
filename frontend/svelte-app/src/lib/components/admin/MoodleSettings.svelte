<script>
    import { onMount } from 'svelte';
    import { getMoodleSettings, configureMoodle } from '$lib/services/moodleService';
    import { clearWorkspaceDirty } from '$lib/services/frontendManage';
    import { Alert, Button, Card, Field, inputClass } from '$lib/ui';
    const checkClass = 'h-4 w-4 rounded border-line text-accent focus:ring-accent';
    let {org = null} = $props();
    let status = $state(null);
    let settings = $state({enabled:false, base_url:'', mode:'readonly', write_groups:[], allow_grade_write:false});
    let forum = $state(false), busy = $state(false), error = $state(''), notice = $state('');
    async function load() {
        status = await getMoodleSettings(org);
        settings = {...status.settings}; forum = settings.write_groups.includes('forum');
    }
    onMount(() => {load().catch(e => error=e.message);});
    async function save(event) {
        event.preventDefault(); const form=event.currentTarget; busy=true; error=''; notice='';
        try {
            await configureMoodle({...settings,write_groups:forum ? ['forum'] : []},org);
            clearWorkspaceDirty(form);
            notice='Organization Moodle settings saved.';
            window.dispatchEvent(new Event('moodle-settings-changed'));
        } catch(e) {error=e.message;} finally {busy=false;}
    }
</script>
<section aria-label="Organization Moodle settings" class="flex max-w-3xl flex-col gap-4">
    {#if error}<Alert tone="danger">{error}</Alert>{/if}
    {#if notice}<Alert tone="success">{notice}</Alert>{/if}
    {#if status}
        <Card title="Moodle">
            <form class="flex flex-col gap-4" data-aac-edit-form onsubmit={save}>
                <label class="flex items-center gap-2 text-sm text-ink"><input type="checkbox" bind:checked={settings.enabled} disabled={busy} class={checkClass} /> Enable Moodle connector</label>
                <Field id="moodle-base-url" label="Allowed Moodle base URL">
                    <input id="moodle-base-url" type="url" bind:value={settings.base_url} required={settings.enabled} placeholder="https://moodle.example.org" disabled={busy} class={inputClass} />
                </Field>
                <Field id="moodle-mode" label="Access mode">
                    <select id="moodle-mode" bind:value={settings.mode} disabled={busy} class={inputClass}><option value="readonly">Read only</option><option value="full">Allow selected writes</option></select>
                </Field>
                <label class="flex items-center gap-2 text-sm text-ink"><input type="checkbox" bind:checked={forum} disabled={busy || settings.mode !== 'full'} class="{checkClass} disabled:opacity-50" /> Allow forum replies and new discussions</label>
                <label class="flex items-center gap-2 text-sm text-ink"><input type="checkbox" bind:checked={settings.allow_grade_write} disabled={busy || settings.mode !== 'full'} class="{checkClass} disabled:opacity-50" /> Allow reviewed grade proposals to be saved</label>
                <p class="text-xs text-muted">Grade writes are off by default. The teacher must see the submission, proposed grade and rationale before confirming a save. AI assessment remains a proposal for teacher review.</p>
                <p class="text-xs text-muted">{status.privacy_notice}</p>
                <div><Button type="submit" disabled={busy}>Save organization settings</Button></div>
            </form>
        </Card>
    {/if}
</section>
