<script>
    /**
     * ChatAnalytics Component
     * Displays chat analytics and conversation history for a learning assistant
     * 
     * Features:
     * - Usage statistics cards
     * - Date range filtering
     * - Paginated chat list
     * - Inline expandable chat details (no modal)
     * 
     * Created: December 27, 2025
     * Updated: December 28, 2025 - Replaced modal with inline expandable rows
     */
    
    import { onMount } from 'svelte';
    import { _ } from '$lib/i18n';
    import { renderMarkdownWithMath } from '$lib/utils/renderMarkdown.js';
    import Pagination from '$lib/components/common/Pagination.svelte';
    import { Alert, Badge, Button, Card, EmptyState, Field, Icon, Spinner, inputClass } from '$lib/ui';
    import { 
        getAssistantChats, 
        getAssistantStats, 
        getAssistantTimeline,
        getChatDetail,
        formatDate,
        formatShortDate 
    } from '$lib/services/analyticsService';
    
    // Props
    let { assistant = null } = $props();
    
    // State
    let loading = $state(true);
    let error = $state('');
    let stats = $state(/** @type {any} */ (null));
    let chats = $state([]);
    let timeline = $state([]);
    
    // Pagination state
    let currentPage = $state(1);
    let totalPages = $state(1);
    let totalItems = $state(0);
    let itemsPerPage = $state(20);
    
    // Filter state
    let startDate = $state('');
    let endDate = $state('');
    let selectedUserId = $state('');
    let searchContent = $state('');
    let showFilters = $state(false);
    let uniqueUsers = $state([]);
    
    // Expanded chats state (replaces modal)
    // Map of chat.id -> { loading: boolean, messages: [], error: string|null }
    let expandedChats = $state(/** @type {Record<string, any>} */ ({}));
    
    // Derived values
    let assistantId = $derived(assistant?.id);
    let assistantName = $derived(assistant?.name || 'Assistant');
    let hasActiveFilters = $derived(startDate || endDate || selectedUserId || searchContent);
    // Only show timeline if we have at least 3 days with activity - otherwise it's not meaningful
    let hasTimelineData = $derived(
        timeline.length >= 3 && timeline.filter(t => t.chat_count > 0).length >= 2
    );
    
    // Load data on mount and when assistant changes
    $effect(() => {
        if (assistantId) {
            loadData();
        }
    });
    
    async function loadData() {
        loading = true;
        error = '';
        // Clear expanded chats when reloading data
        expandedChats = {};
        
        try {
            // Load stats and chats in parallel
            const [statsResult, chatsResult] = await Promise.all([
                getAssistantStats(assistantId),
                getAssistantChats(assistantId, {
                    page: currentPage,
                    perPage: itemsPerPage,
                    startDate: startDate || undefined,
                    endDate: endDate || undefined,
                    userId: selectedUserId || undefined,
                    searchContent: searchContent || undefined
                })
            ]);
            
            stats = statsResult.stats;
            chats = chatsResult.chats;
            totalItems = chatsResult.total;
            totalPages = chatsResult.total_pages;
            
            // Extract unique users from all chats for filter dropdown
            // Only update on first load or when no user filter is active
            if (!selectedUserId && chatsResult.chats) {
                const userMap = new Map();
                chatsResult.chats.forEach(chat => {
                    if (chat.user_id && !userMap.has(chat.user_id)) {
                        userMap.set(chat.user_id, {
                            id: chat.user_id,
                            name: chat.user_name || 'Anonymous'
                        });
                    }
                });
                uniqueUsers = Array.from(userMap.values());
            }
            
            // Also load timeline for recent activity
            try {
                const timelineResult = await getAssistantTimeline(assistantId, {
                    period: 'day'
                });
                timeline = timelineResult.data.slice(-14); // Last 14 days
            } catch (e) {
                console.warn('Failed to load timeline:', e);
                timeline = [];
            }
            
        } catch (e) {
            console.error('Error loading analytics:', e);
            error = e.response?.data?.detail || e.message || 'Failed to load analytics';
        } finally {
            loading = false;
        }
    }
    
    async function handleFilter() {
        currentPage = 1;
        await loadData();
    }
    
    async function handleClearFilter() {
        startDate = '';
        endDate = '';
        selectedUserId = '';
        searchContent = '';
        showFilters = false;
        currentPage = 1;
        await loadData();
    }
    
    function handlePageChange(event) {
        currentPage = event.detail.page;
        loadData();
    }
    
    function handleItemsPerPageChange(event) {
        itemsPerPage = event.detail.itemsPerPage;
        currentPage = 1;
        loadData();
    }
    
    /**
     * Toggle chat expansion - loads detail on first open
     */
    async function toggleChatExpansion(chat) {
        const chatId = chat.id;
        
        // If already expanded, collapse it
        if (expandedChats[chatId]) {
            const { [chatId]: removed, ...rest } = expandedChats;
            expandedChats = rest;
            return;
        }
        
        // Expand and load details
        expandedChats = {
            ...expandedChats,
            [chatId]: { loading: true, messages: [], error: null }
        };
        
        try {
            const detail = await getChatDetail(assistantId, chatId);
            expandedChats = {
                ...expandedChats,
                [chatId]: { loading: false, messages: detail.messages || [], error: null }
            };
        } catch (e) {
            console.error('Error loading chat detail:', e);
            expandedChats = {
                ...expandedChats,
                [chatId]: { loading: false, messages: [], error: 'Failed to load messages' }
            };
        }
    }
    
    /**
     * Check if a chat is expanded
     */
    function isExpanded(chatId) {
        return !!expandedChats[chatId];
    }

    let activeFilterCount = $derived((startDate ? 1 : 0) + (endDate ? 1 : 0) + (selectedUserId ? 1 : 0) + (searchContent ? 1 : 0));
    let maxTimelineChats = $derived(Math.max(1, ...timeline.map((t) => t.chat_count)));
</script>

{#if !loading && !error && assistant?.id}
<span hidden data-aac-resource="assistant" data-aac-id={assistant.id} data-aac-tab="activity"></span>
{/if}

{#snippet stat(/** @type {any} */ value, /** @type {string} */ label)}
    <div class="min-w-0">
        <dd class="text-xl font-bold text-ink tabular-nums">{value}</dd>
        <dt class="truncate text-xs text-muted">{label}</dt>
    </div>
{/snippet}

<div class="flex flex-col gap-5">
    {#if error}
        <Alert tone="danger">
            {error}
            {#snippet actions()}<Button size="sm" onclick={loadData}>Refresh</Button>{/snippet}
        </Alert>
    {/if}

    {#if loading && !stats}
        <p class="flex items-center gap-2 py-6 text-sm text-muted" role="status"><Spinner />Loading analytics...</p>
    {:else}
        {#if stats}
            <div class="flex items-center gap-4 rounded-xl border border-line bg-surface px-5 py-4">
                <dl class="grid min-w-0 flex-1 grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4" aria-label="Chat history and usage for {assistantName}">
                    {@render stat(stats.total_chats, $_('analytics.stats.chats'))}
                    {@render stat(stats.unique_users, $_('analytics.stats.users'))}
                    {@render stat(stats.total_messages, $_('analytics.stats.messages'))}
                    {@render stat(stats.avg_messages_per_chat, $_('analytics.stats.messagesPerChat'))}
                </dl>
                <Button variant="ghost" iconOnly class="shrink-0 self-start" onclick={loadData} disabled={loading} title="Refresh" aria-label="Refresh">
                    <Icon name="refresh" size={16} class={loading ? 'animate-spin' : ''} />
                </Button>
            </div>
        {/if}

        {#if hasTimelineData}
            <Card title="Recent Activity (Last 14 Days)">
                <div class="flex h-24 items-end gap-1">
                    {#each timeline as point}
                        <div
                            class="min-w-0 flex-1 rounded-t-sm bg-accent"
                            style="height: {point.chat_count > 0 ? Math.max((point.chat_count / maxTimelineChats) * 100, 8) : 2}%"
                            title="{point.date}: {point.chat_count} chat{point.chat_count !== 1 ? 's' : ''}, {point.message_count} message{point.message_count !== 1 ? 's' : ''}"
                        ></div>
                    {/each}
                </div>
                <div class="mt-1 flex gap-1 border-t border-line pt-1">
                    {#each timeline as point, index}
                        <div class="min-w-0 flex-1 text-center text-[10px] text-muted tabular-nums {index % 2 ? 'hidden sm:block' : ''}">{point.date.slice(-5)}</div>
                    {/each}
                </div>
            </Card>
        {/if}

        <div class="overflow-hidden rounded-xl border border-line bg-surface">
            <div class="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <h2 class="text-sm font-bold text-ink">Chat History <span class="ml-1 font-medium text-muted tabular-nums">{totalItems}</span></h2>
                <Button size="sm" onclick={() => showFilters = !showFilters} aria-expanded={showFilters}>
                    <Icon name="filter" size={14} />
                    {hasActiveFilters ? 'Filters Active' : 'Filter Results'}
                    {#if hasActiveFilters}<Badge tone="success">{activeFilterCount} active</Badge>{/if}
                </Button>
            </div>

            {#if showFilters}
                <div class="flex flex-col gap-4 border-t border-line bg-canvas px-5 py-4">
                    <Field id="content-search" label="Search Content" help="Use % for any characters, _ for single character">
                        <div class="flex gap-2">
                            <input type="text" id="content-search" bind:value={searchContent} placeholder="Search in chat messages..." class="{inputClass} min-w-0 flex-1" />
                            <Button class="font-mono" onclick={() => searchContent += '%'} title="Insert wildcard (%) - matches any characters" aria-label="Insert wildcard %">%</Button>
                            <Button class="font-mono" onclick={() => searchContent += '_'} title="Insert single char wildcard (_) - matches one character" aria-label="Insert single character wildcard _">_</Button>
                        </div>
                    </Field>
                    <div class="flex flex-wrap items-end gap-4">
                        <Field id="start-date" label="From">
                            <input type="date" id="start-date" bind:value={startDate} class={inputClass} />
                        </Field>
                        <Field id="end-date" label="To">
                            <input type="date" id="end-date" bind:value={endDate} class={inputClass} />
                        </Field>
                        {#if uniqueUsers.length > 0}
                            <Field id="user-filter" label="User" class="min-w-40">
                                <select id="user-filter" bind:value={selectedUserId} class={inputClass}>
                                    <option value="">All users</option>
                                    {#each uniqueUsers as user}
                                        <option value={user.id}>{user.name}</option>
                                    {/each}
                                </select>
                            </Field>
                        {/if}
                        <div class="flex gap-2">
                            <Button variant="primary" onclick={handleFilter}>Apply</Button>
                            {#if hasActiveFilters}
                                <Button onclick={handleClearFilter}>Clear all</Button>
                            {/if}
                        </div>
                    </div>
                </div>
            {/if}

            {#if chats.length === 0}
                <EmptyState class="border-t border-line" title="No chat conversations found for this assistant." />
            {:else}
                <ul class="border-t border-line">
                    {#each chats as chat}
                        {@const expanded = isExpanded(chat.id)}
                        {@const chatDetail = expandedChats[chat.id]}
                        <li class="border-b border-line last:border-b-0">
                            <button
                                type="button"
                                class="flex w-full cursor-pointer items-center gap-3 px-5 py-3 text-left hover:bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                                aria-expanded={expanded}
                                title={expanded ? 'Hide conversation' : 'Show conversation'}
                                onclick={() => toggleChatExpansion(chat)}
                            >
                                <Icon name={expanded ? 'chevronDown' : 'chevronRight'} size={16} class="text-muted" />
                                <span class="min-w-0 flex-1">
                                    <span class="block truncate text-sm font-semibold text-ink">{chat.title || 'Untitled Chat'}</span>
                                    <span class="block truncate text-sm text-muted">{chat.user_name || 'Anonymous'} · <span class="tabular-nums">{formatShortDate(chat.created_at)}</span></span>
                                </span>
                                <span class="shrink-0 text-sm text-muted tabular-nums" title="Messages">{chat.message_count} <span class="hidden sm:inline">messages</span></span>
                            </button>
                            {#if expanded}
                                <div class="flex max-h-96 flex-col gap-3 overflow-y-auto border-t border-line bg-canvas px-5 py-4">
                                    {#if chatDetail?.loading}
                                        <p class="flex items-center gap-2 text-sm text-muted" role="status"><Spinner />Loading conversation...</p>
                                    {:else if chatDetail?.error}
                                        <Alert tone="danger">{chatDetail.error}</Alert>
                                    {:else if chatDetail?.messages && chatDetail.messages.length > 0}
                                        {#each chatDetail.messages as message}
                                            <div class="flex {message.role === 'user' ? 'justify-end' : 'justify-start'}">
                                                <div class="max-w-[85%] min-w-0 rounded-xl px-3.5 py-2 {message.role === 'user' ? 'bg-primary text-primary-ink' : 'border border-line bg-surface text-ink'}">
                                                    <div class="mb-0.5 text-xs opacity-75">
                                                        {message.role === 'user' ? 'User' : 'Assistant'}{#if message.timestamp}<span class="tabular-nums"> · {formatDate(message.timestamp)}</span>{/if}
                                                    </div>
                                                    <div class="text-sm leading-relaxed break-words whitespace-pre-wrap">
                                                        {@html renderMarkdownWithMath(message.content)}
                                                    </div>
                                                </div>
                                            </div>
                                        {/each}
                                    {:else}
                                        <p class="text-sm text-muted">No messages in this conversation.</p>
                                    {/if}
                                </div>
                            {/if}
                        </li>
                    {/each}
                </ul>
            {/if}
        </div>

        {#if chats.length > 0}
            <Pagination
                {currentPage}
                {totalPages}
                {totalItems}
                {itemsPerPage}
                on:pageChange={handlePageChange}
                on:itemsPerPageChange={handleItemsPerPageChange}
            />
        {/if}
    {/if}
</div>
