<script>
    import { onMount } from 'svelte';
    import { _ } from '$lib/i18n';
    import { base } from '$app/paths';
    import { Alert, Badge, Button, Card, EmptyState, Icon, Spinner } from '$lib/ui';

    /**
     * One user's resources, read-only: what they own and what is shared with them. Shown to a
     * system administrator looking at a user.
     * @type {{ profile?: any, isLoading?: boolean, error?: string | null, onRetry?: () => void }}
     */
    let {
        profile = null,
        isLoading = false,
        error = null,
        onRetry = () => {}
    } = $props();

    // Auto-retry: if dashboard has no data 1.5s after mount, trigger reload
    onMount(() => {
        const timer = setTimeout(() => {
            if (!profile && !isLoading && !error) {
                onRetry();
            }
        }, 1500);
        return () => clearTimeout(timer);
    });

    /** Which kind of owned resource the list shows. The four tiles choose it. */
    let section = $state(/** @type {'assistants' | 'knowledge_bases' | 'rubrics' | 'templates'} */ ('assistants'));

    /**
     * Format a unix timestamp to a readable date
     * @param {number|null|undefined} ts
     */
    function formatDate(ts) {
        if (!ts) return '-';
        return new Date(ts * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    }

    /**
     * Get a translated org role label
     * @param {string|null|undefined} role
     */
    function orgRoleLabel(role) {
        if (!role) return '-';
        const key = `home.dashboard.orgRole.${role}`;
        return $_(key, { default: role.charAt(0).toUpperCase() + role.slice(1) });
    }

    /** @param {string} text */
    const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
    /** @param {string | undefined} name */
    const assistantName = (name) => (name || '').replace(/^\d+_/, '');

    let owned = $derived(profile?.owned);

    /** The four kinds of resource, each with its total and one detail. */
    let tiles = $derived(
        /** @type {{ id: 'assistants' | 'knowledge_bases' | 'rubrics' | 'templates', icon: any, label: string, total: number, detail: string }[]} */ (owned
            ? [
                    { id: 'assistants', icon: 'assistant', label: $_('home.dashboard.assistants', { default: 'Assistants' }), total: owned.assistants.total, detail: `${owned.assistants.published} ${$_('home.dashboard.published', { default: 'published' })}` },
                    { id: 'knowledge_bases', icon: 'book', label: $_('home.dashboard.knowledgeBases', { default: 'Knowledge Bases' }), total: owned.knowledge_bases.total, detail: `${owned.knowledge_bases.shared} ${$_('home.dashboard.shared', { default: 'shared' })}` },
                    { id: 'rubrics', icon: 'grid', label: $_('home.dashboard.rubrics', { default: 'Rubrics' }), total: owned.rubrics.total, detail: `${owned.rubrics.public} ${$_('home.dashboard.public', { default: 'public' })}` },
                    { id: 'templates', icon: 'file', label: $_('home.dashboard.templates', { default: 'Prompt Templates' }), total: owned.templates.total, detail: `${owned.templates.shared} ${$_('home.dashboard.shared', { default: 'shared' })}` }
                ]
            : [])
    );

    /** The owned resources of the chosen kind, as rows: name, one line, one status. */
    let ownedRows = $derived.by(() => {
        if (!owned) return [];
        const sharedLabel = capital($_('home.dashboard.shared', { default: 'shared' }));
        const privateLabel = capital($_('home.dashboard.private', { default: 'private' }));
        const publicLabel = capital($_('home.dashboard.public', { default: 'public' }));
        /** @type {{ key: string, name: string, href?: string, description?: string, status: string, on: boolean }[]} */
        let rows = [];
        if (section === 'assistants') {
            rows = owned.assistants.items.map((/** @type {any} */ a) => ({ key: `a${a.id}`, name: assistantName(a.name), href: `/assistants?view=detail&id=${a.id}`, description: a.description, status: a.published ? $_('common.published', { default: 'Published' }) : $_('home.dashboard.draft', { default: 'Draft' }), on: !!a.published }));
        } else if (section === 'knowledge_bases') {
            rows = owned.knowledge_bases.items.map((/** @type {any} */ k) => ({ key: `k${k.kb_id}`, name: k.kb_name, href: `/knowledgebases?view=detail&id=${k.kb_id}`, status: k.is_shared ? sharedLabel : privateLabel, on: !!k.is_shared }));
        } else if (section === 'rubrics') {
            rows = owned.rubrics.items.map((/** @type {any} */ r, /** @type {number} */ i) => ({ key: `r${r.id ?? i}`, name: r.title, description: r.description, status: r.is_public ? publicLabel : privateLabel, on: !!r.is_public }));
        } else {
            rows = owned.templates.items.map((/** @type {any} */ t, /** @type {number} */ i) => ({ key: `t${t.id ?? i}`, name: t.name, description: t.description, status: t.is_shared ? sharedLabel : privateLabel, on: !!t.is_shared }));
        }
        return rows;
    });

    /** Everything shared with this user, in one list, each row saying what it is and whose. */
    let sharedRows = $derived.by(() => {
        const from = profile?.shared_with_me;
        if (!from) return [];
        /** @param {any} item */
        const owner = (item) => item.owner_name || item.owner_email || '';
        const sharedBy = $_('home.dashboard.sharedBy', { default: 'Shared by' });
        /** @param {string} kind @param {any} item */
        const meta = (kind, item) => [kind, owner(item) && `${sharedBy} ${owner(item)}`, item.shared_at && formatDate(item.shared_at)].filter(Boolean).join(' · ');
        return [
            ...(from.assistants?.items ?? []).map((/** @type {any} */ a) => ({ key: `a${a.id}`, name: assistantName(a.name), href: `/assistants?view=detail&id=${a.id}`, meta: meta($_('home.dashboard.assistants', { default: 'Assistants' }), a) })),
            ...(from.knowledge_bases?.items ?? []).map((/** @type {any} */ k) => ({ key: `k${k.kb_id}`, name: k.kb_name, href: `/knowledgebases?view=detail&id=${k.kb_id}`, meta: meta($_('home.dashboard.knowledgeBases', { default: 'Knowledge Bases' }), k) })),
            ...(from.rubrics?.items ?? []).map((/** @type {any} */ r, /** @type {number} */ i) => ({ key: `r${r.id ?? i}`, name: r.title, href: undefined, meta: meta($_('home.dashboard.rubrics', { default: 'Rubrics' }), r) })),
            ...(from.templates?.items ?? []).map((/** @type {any} */ t, /** @type {number} */ i) => ({ key: `t${t.id ?? i}`, name: t.name, href: undefined, meta: meta($_('home.dashboard.templates', { default: 'Prompt Templates' }), t) }))
        ];
    });
</script>

{#if isLoading}
    <p class="flex items-center gap-2 py-6 text-sm text-muted" role="status"><Spinner />{$_('home.dashboard.loading', { default: 'Loading your dashboard...' })}</p>
{:else if error}
    <Alert tone="danger">
        {error}
        {#snippet actions()}
            <Button size="sm" onclick={onRetry}>{$_('home.dashboard.retry', { default: 'Try Again' })}</Button>
        {/snippet}
    </Alert>
{:else if profile}
    <div class="flex flex-col gap-5">
        <div>
            <h2 class="text-lg leading-tight font-bold text-ink">
                {$_('home.dashboard.welcome', { default: 'Welcome back, {name}!', values: { name: profile.user.name || profile.user.email } })}
            </h2>
            <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                <span>{profile.user.email}</span>
                {#if profile.organization}
                    <span aria-hidden="true">·</span>
                    <span class="inline-flex items-center gap-1"><Icon name="organization" size={15} />{profile.organization.name}</span>
                    <span aria-hidden="true">·</span>
                    <span>{$_('home.dashboard.role', { default: 'Role' })}: {orgRoleLabel(profile.organization.role)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{$_('home.dashboard.memberSince', { default: 'Member since' })} {formatDate(profile.user.created_at)}</span>
                {/if}
            </p>
        </div>

        <!-- The four totals; the chosen one decides what the list below shows. -->
        <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {#each tiles as tile (tile.id)}
                <button
                    type="button"
                    aria-pressed={section === tile.id}
                    onclick={() => (section = tile.id)}
                    class="flex min-w-0 cursor-pointer flex-col items-start gap-2 rounded-xl border bg-surface px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-accent {section === tile.id ? 'border-accent ring-1 ring-accent' : 'border-line hover:border-muted'}"
                >
                    <span class="flex max-w-full items-center gap-2 text-sm font-semibold text-ink"><Icon name={tile.icon} class="text-muted" /><span class="truncate">{tile.label}</span></span>
                    <span class="flex flex-wrap items-baseline gap-x-2">
                        <span class="text-2xl leading-none font-bold text-ink tabular-nums">{tile.total}</span>
                        <span class="text-xs text-muted tabular-nums">{tile.detail}</span>
                    </span>
                </button>
            {/each}
        </div>

        <div class="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
            <Card title={$_('home.dashboard.owned', { default: 'My Resources' })} padded={false}>
                {#snippet aside()}
                    <span class="text-xs text-muted">{tiles.find((tile) => tile.id === section)?.label}</span>
                {/snippet}
                {#if ownedRows.length}
                    <ul class="border-t border-line">
                        {#each ownedRows as row (row.key)}
                            <li class="relative flex items-center gap-4 border-b border-line px-5 py-3 last:border-b-0 hover:bg-canvas">
                                <div class="min-w-0 flex-1">
                                    {#if row.href}
                                        <a href="{base}{row.href}" class="block truncate text-sm font-semibold text-ink after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-accent">{row.name}</a>
                                    {:else}
                                        <p class="truncate text-sm font-semibold text-ink">{row.name}</p>
                                    {/if}
                                    {#if row.description}<p class="truncate text-sm text-muted">{row.description}</p>{/if}
                                </div>
                                <Badge tone={row.on ? 'success' : 'neutral'} dot>{row.status}</Badge>
                                {#if row.href}<Icon name="chevronRight" size={16} class="text-muted" />{/if}
                            </li>
                        {/each}
                    </ul>
                {:else}
                    <p class="px-5 pb-5 text-sm text-muted">{$_('home.dashboard.noResources', { default: 'No resources yet' })}</p>
                {/if}
            </Card>

            <Card title={$_('home.dashboard.sharedWithMe', { default: 'Shared with Me' })} padded={false}>
                {#if sharedRows.length}
                    <ul class="border-t border-line">
                        {#each sharedRows as row (row.key)}
                            <li class="relative flex items-center gap-4 border-b border-line px-5 py-3 last:border-b-0 hover:bg-canvas">
                                <div class="min-w-0 flex-1">
                                    {#if row.href}
                                        <a href="{base}{row.href}" class="block truncate text-sm font-semibold text-ink after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-accent">{row.name}</a>
                                    {:else}
                                        <p class="truncate text-sm font-semibold text-ink">{row.name}</p>
                                    {/if}
                                    <p class="truncate text-sm text-muted">{row.meta}</p>
                                </div>
                                {#if row.href}<Icon name="chevronRight" size={16} class="text-muted" />{/if}
                            </li>
                        {/each}
                    </ul>
                {:else}
                    <p class="px-5 pb-5 text-sm text-muted">{$_('home.dashboard.noSharedResources', { default: 'Nothing shared with you yet' })}</p>
                {/if}
            </Card>
        </div>
    </div>
{:else}
    <div class="rounded-xl border border-line bg-surface">
        <EmptyState title={$_('home.dashboard.loading', { default: 'Loading your dashboard...' })}>
            <Button onclick={onRetry}>{$_('home.dashboard.retry', { default: 'Try Again' })}</Button>
        </EmptyState>
    </div>
{/if}
