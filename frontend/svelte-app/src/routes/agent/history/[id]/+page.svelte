<script>
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { _ } from '$lib/i18n';
    import { getSession } from '$lib/services/aacService';
    import { openTab } from '$lib/stores/aacStore.svelte';
    import { goto } from '$app/navigation';
    import { renderMarkdownWithMath } from '$lib/utils/renderMarkdown.js';
    import { base } from '$app/paths';
    import { Alert, Badge, Button, Card, Icon, PageHeader, Spinner } from '$lib/ui';

    let session = $state(/** @type {any} */ (null));
    let loading = $state(true);
    let error = $state('');

    // Don't write state on a destroyed component if the user navigates away
    // while the session fetch is in flight. (#352, L1)
    let isMounted = true;
    onDestroy(() => { isMounted = false; });

    function renderMarkdown(text) {
        if (!text) return '';
        // Sanitized render — persisted agent/LLM output is untrusted (#417).
        return renderMarkdownWithMath(text);
    }

    onMount(async () => {
        const id = $page.params.id;
        try {
            const data = await getSession(id);
            if (!isMounted) return;
            session = data;
        } catch (e) {
            if (!isMounted) return;
            if (e instanceof Error && e.message.startsWith('Session expired')) return;
            error = e.message || 'Session not found';
        } finally {
            if (isMounted) loading = false;
        }
    });

    function getVisibleMessages() {
        if (!session) return [];
        return (session.conversation || []).filter(
            m => (m.role === 'user' && !(m.content || '').startsWith('[System:') && !(m.content || '').startsWith('[Application workflow instructions]'))
              || (m.role === 'assistant' && m.content && !m.tool_calls)
        );
    }

    function formatDate(iso) {
        if (!iso) return '-';
        return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
    }

    async function resumeSession() {
        if (!session) return;
        openTab(session.id, session.title || 'Session', session.assistant_id, session.skill_info?.skill_id);
        await goto(`${base}/agent?session=${session.id}`);
    }
</script>

<div class="mx-auto flex w-full max-w-6xl flex-col gap-5">
    <PageHeader
        title={session ? (session.title || session.id.slice(0, 12)) : $_('agent.history.session', { default: 'Session' })}
        crumbs={[{ label: $_('agent.history.title', { default: 'LAMB LEGATUS sessions' }), href: `${base}/agent/history` }]}
    >
        {#snippet meta()}
            {#if session}<Badge tone={session.status === 'active' ? 'success' : 'neutral'} dot>{session.status}</Badge>{/if}
        {/snippet}
        {#snippet actions()}
            {#if session?.status === 'active'}
                <Button variant="ai" class="focus-visible:outline-ai!" onclick={resumeSession}><Icon name="spark" size={16} />Resume</Button>
            {/if}
        {/snippet}
    </PageHeader>

    {#if loading}
        <p class="flex items-center justify-center gap-2 py-6 text-sm text-muted" role="status"><Spinner />Loading...</p>
    {:else if error}
        <Alert tone="danger">{error}</Alert>
    {:else if session}
        <p class="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted tabular-nums">
            <span>Created: {formatDate(session.created_at)}</span>
            <span>Updated: {formatDate(session.updated_at)}</span>
            {#if session.assistant_id}
                <span>Assistant: #{session.assistant_id}</span>
            {/if}
        </p>

        <Card title="Conversation" class="max-w-3xl">
            <div class="flex flex-col gap-3">
                {#each getVisibleMessages() as msg}
                    {#if msg.role === 'user'}
                        <div class="ml-8 max-w-full self-end rounded-xl rounded-br-sm bg-sunken px-3 py-2 text-sm whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">{msg.content}</div>
                    {:else if msg.role === 'assistant'}
                        <div class="prose prose-sm mr-8 max-w-none self-start rounded-xl rounded-bl-sm bg-ai-soft px-3 py-2 text-ink [overflow-wrap:anywhere]">
                            {@html renderMarkdown(msg.content)}
                        </div>
                    {/if}
                {/each}
                {#if getVisibleMessages().length === 0}
                    <p class="py-4 text-center text-sm text-muted">No messages in this session.</p>
                {/if}
            </div>
        </Card>

        {#if session.tool_audit?.length}
            <details class="max-w-3xl rounded-xl border border-line bg-surface">
                <summary class="cursor-pointer px-5 py-3 text-sm font-semibold text-ink tabular-nums">Tool Audit ({session.tool_audit.length} calls, {session.tool_audit.filter(e => !e.success).length} errors)</summary>
                <div class="overflow-x-auto border-t border-line">
                    <table class="min-w-full text-left font-mono text-xs">
                        <thead>
                            <tr class="font-sans text-muted">
                                <th class="px-5 py-2 font-semibold">Time</th>
                                <th class="px-3 py-2 font-semibold">Status</th>
                                <th class="px-3 py-2 text-right font-semibold">Duration</th>
                                <th class="px-5 py-2 font-semibold">Command</th>
                            </tr>
                        </thead>
                        <tbody>
                            {#each session.tool_audit as e}
                                <tr class="border-t border-line">
                                    <td class="px-5 py-1.5 whitespace-nowrap text-muted tabular-nums">{(e.ts || '').slice(11, 19)}</td>
                                    <td class="px-3 py-1.5 {e.success ? 'text-muted' : 'font-semibold text-danger'}">{e.success ? 'ok' : 'FAIL'}</td>
                                    <td class="px-3 py-1.5 text-right whitespace-nowrap text-muted tabular-nums">{Math.round(e.elapsed_ms || 0)}ms</td>
                                    <td class="px-5 py-1.5 text-ink [overflow-wrap:anywhere]">{e.command || '?'}</td>
                                </tr>
                            {/each}
                        </tbody>
                    </table>
                </div>
            </details>
        {/if}
    {/if}
</div>
