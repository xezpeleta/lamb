<script>
    import { _ } from '$lib/i18n';
    import { Alert, Button, EmptyState, Icon, Spinner } from '$lib/ui';
    
    /**
     * @typedef {Object} SystemStats
     * @property {{ total: number, enabled: number, disabled: number, creators: number, end_users: number }} users
     * @property {{ total: number, active: number, inactive: number }} organizations
     * @property {{ total: number, published: number, unpublished: number }} assistants
     * @property {{ total: number, shared: number }} knowledge_bases
     * @property {{ total: number, public: number }} rubrics
     * @property {{ total: number, shared: number }} templates
     */
    
    // Props
    /** @type {{ systemStats?: SystemStats | null, isLoading?: boolean, error?: string | null, localeLoaded?: boolean, onRefresh?: () => void, onShowUsers?: () => void, onShowOrganizations?: () => void }} */
    let { 
        systemStats = null,
        isLoading = false,
        error = null,
        localeLoaded = true,
        onRefresh = () => {},
        onShowUsers = () => {},
        onShowOrganizations = () => {}
    } = $props();

    /**
     * A string from the catalogue, or its English text while the locale is loading.
     * @param {string} key
     * @param {string} fallback
     */
    const t = (key, fallback) => (localeLoaded ? $_(key, { default: fallback }) : fallback);

    /** The six numbers of the platform. The first two open the grid they count. */
    let tiles = $derived(
        /** @type {{ id: string, icon: any, label: string, total: number, details: string[], open?: () => void }[]} */ (systemStats
            ? [
                    {
                        id: 'users',
                        icon: 'users',
                        label: t('admin.tabs.users', 'Users'),
                        total: systemStats.users.total,
                        details: [
                            `${systemStats.users.enabled} ${t('admin.dashboard.active', 'active')}`,
                            ...(systemStats.users.disabled > 0 ? [`${systemStats.users.disabled} ${t('admin.dashboard.disabled', 'disabled')}`] : []),
                            `${systemStats.users.creators} ${t('admin.dashboard.creators', 'creators')}`,
                            `${systemStats.users.end_users} ${t('admin.dashboard.endUsers', 'end users')}`
                        ],
                        open: onShowUsers
                    },
                    {
                        id: 'organizations',
                        icon: 'organization',
                        label: t('admin.tabs.organizations', 'Organizations'),
                        total: systemStats.organizations.total,
                        details: [
                            `${systemStats.organizations.active} ${t('admin.dashboard.active', 'active')}`,
                            ...(systemStats.organizations.inactive > 0 ? [`${systemStats.organizations.inactive} ${t('admin.dashboard.inactive', 'inactive')}`] : [])
                        ],
                        open: onShowOrganizations
                    },
                    {
                        id: 'assistants',
                        icon: 'assistant',
                        label: t('home.dashboard.assistants', 'Assistants'),
                        total: systemStats.assistants.total,
                        details: [
                            `${systemStats.assistants.published} ${t('home.dashboard.published', 'published')}`,
                            `${systemStats.assistants.unpublished} ${t('admin.dashboard.drafts', 'drafts')}`
                        ]
                    },
                    {
                        id: 'knowledge_bases',
                        icon: 'book',
                        label: t('home.dashboard.knowledgeBases', 'Knowledge Bases'),
                        total: systemStats.knowledge_bases.total,
                        details: [
                            `${systemStats.knowledge_bases.shared} ${t('home.dashboard.shared', 'shared')}`,
                            `${systemStats.knowledge_bases.total - systemStats.knowledge_bases.shared} ${t('home.dashboard.private', 'private')}`
                        ]
                    },
                    {
                        id: 'rubrics',
                        icon: 'grid',
                        label: t('home.dashboard.rubrics', 'Rubrics'),
                        total: systemStats.rubrics.total,
                        details: [
                            `${systemStats.rubrics.public} ${t('home.dashboard.public', 'public')}`,
                            `${systemStats.rubrics.total - systemStats.rubrics.public} ${t('home.dashboard.private', 'private')}`
                        ]
                    },
                    {
                        id: 'templates',
                        icon: 'file',
                        label: t('home.dashboard.templates', 'Prompt Templates'),
                        total: systemStats.templates.total,
                        details: [
                            `${systemStats.templates.shared} ${t('home.dashboard.shared', 'shared')}`,
                            `${systemStats.templates.total - systemStats.templates.shared} ${t('home.dashboard.private', 'private')}`
                        ]
                    }
                ]
            : [])
    );
</script>

{#snippet tile(/** @type {{ icon: any, label: string, total: number, details: string[] }} */ item)}
    <span class="flex items-center gap-2 text-sm font-semibold text-ink"><Icon name={item.icon} class="text-muted" />{item.label}</span>
    <span class="text-3xl leading-none font-bold text-ink tabular-nums">{item.total}</span>
    <span class="text-xs text-muted tabular-nums">{item.details.join(' · ')}</span>
{/snippet}

<div class="flex flex-col gap-5">
    {#if isLoading}
        <p class="flex items-center gap-2 py-6 text-sm text-muted" role="status"><Spinner />{t('admin.dashboard.loadingStats', 'Loading system statistics...')}</p>
    {:else if error}
        <Alert tone="danger">
            {error}
            {#snippet actions()}
                <Button size="sm" onclick={onRefresh}>{t('admin.dashboard.tryAgain', 'Try again')}</Button>
            {/snippet}
        </Alert>
    {:else if systemStats}
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {#each tiles as item (item.id)}
                {#if item.open}
                    <button type="button" onclick={item.open} class="flex cursor-pointer flex-col items-start gap-3 rounded-xl border border-line bg-surface px-5 py-4 text-left hover:border-muted focus-visible:outline-2 focus-visible:outline-accent">
                        {@render tile(item)}
                    </button>
                {:else}
                    <div class="flex flex-col items-start gap-3 rounded-xl border border-line bg-surface px-5 py-4">
                        {@render tile(item)}
                    </div>
                {/if}
            {/each}
        </div>

        <div class="flex flex-wrap gap-2" role="group" aria-label={t('home.dashboard.quickActions', 'Quick Actions')}>
            <Button onclick={onShowUsers}><Icon name="users" />{t('admin.dashboard.manageUsers', 'Manage Users')}</Button>
            <Button onclick={onShowOrganizations}><Icon name="organization" />{t('admin.dashboard.manageOrganizations', 'Manage Organizations')}</Button>
            <Button variant="ghost" onclick={onRefresh}><Icon name="refresh" />{t('admin.dashboard.refreshStats', 'Refresh Stats')}</Button>
        </div>
    {:else}
        <div class="rounded-xl border border-line bg-surface">
            <EmptyState title={t('admin.dashboard.loadingStats', 'Loading system statistics...')}>
                <Button onclick={onRefresh}>{t('admin.dashboard.loadStats', 'Load Statistics')}</Button>
            </EmptyState>
        </div>
    {/if}
</div>
