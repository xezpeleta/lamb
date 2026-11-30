<script>
    import { onMount } from 'svelte';
    import { browser } from '$app/environment';
    import { _ } from '$lib/i18n';
    import { getApiUrl } from '$lib/config';
    import { Alert, Badge, Button, Card, Icon, Spinner } from '$lib/ui';
    
    // ✅ CORRECT: Props using $props()
    let { 
        assistant = null, 
        token = '', 
        currentUserEmail = '' 
    } = $props();
    
    // ✅ CORRECT: State using $state()
    let organizationUsers = $state([]);
    let sharedUsers = $state([]);
    let selectedUsers = $state([]);
    let ltiUsers = $state([]);
    let showLtiUsers = $state(false);
    let loading = $state(false);
    let loadingUsers = $state(false);
    let errorMessage = $state('');
    let successMessage = $state('');
    let canShare = $state(true);
    let checkingPermission = $state(true);
    
    // ✅ CORRECT: Browser guard
    onMount(() => {
        if (browser && assistant) {
            checkSharingPermission();
            loadSharedUsers();
            loadOrganizationUsers();
        }
    });
    
    // Check if sharing is enabled for organization
    async function checkSharingPermission() {
        if (!browser || !token) return;
        
        checkingPermission = true;
        try {
            const apiUrl = getApiUrl('/creator/lamb/assistant-sharing/check-permission');
            const response = await fetch(apiUrl, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (!response.ok) {
                throw new Error('Failed to check sharing permission');
            }
            
            const data = await response.json();
            canShare = data.can_share ?? true;
        } catch (error) {
            console.error('Error checking sharing permission:', error);
            canShare = true; // Default to true on error
        } finally {
            checkingPermission = false;
        }
    }
    
    // Load users the assistant is currently shared with
    async function loadSharedUsers() {
        if (!browser || !token || !assistant?.id) return;
        
        loading = true;
        errorMessage = '';
        try {
            const apiUrl = getApiUrl(`/creator/lamb/assistant-sharing/shares/${assistant.id}`);
            const response = await fetch(apiUrl, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (!response.ok) {
                throw new Error('Failed to load shared users');
            }
            
            const data = await response.json();
            sharedUsers = data.shares || [];
        } catch (error) {
            console.error('Error loading shared users:', error);
            errorMessage = $_('error_loading_shares') || 'Error loading shared users';
        } finally {
            loading = false;
        }
    }
    
    // Load organization users for sharing selection
    async function loadOrganizationUsers() {
        if (!browser || !token) return;
        
        loadingUsers = true;
        try {
            const apiUrl = getApiUrl('/creator/lamb/assistant-sharing/organization-users');
            const response = await fetch(apiUrl, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (!response.ok) {
                throw new Error('Failed to load organization users');
            }
            
            const users = await response.json();
            organizationUsers = users || [];
        } catch (error) {
            console.error('Error loading organization users:', error);
            errorMessage = $_('error_loading_users') || 'Error loading organization users';
        } finally {
            loadingUsers = false;
        }
    }
    
    // Load LTI users who have accessed the assistant
    async function loadLtiUsers() {
        if (!browser || !token || !assistant?.id) return;
        
        loading = true;
        errorMessage = '';
        try {
            const apiUrl = getApiUrl(`/creator/lamb/assistant-sharing/lti-users/${assistant.id}`);
            const response = await fetch(apiUrl, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (!response.ok) {
                throw new Error('Failed to load LTI users');
            }
            
            const data = await response.json();
            ltiUsers = data.lti_users || [];
        } catch (error) {
            console.error('Error loading LTI users:', error);
            errorMessage = $_('error_loading_lti_users') || 'Error loading LTI users';
        } finally {
            loading = false;
        }
    }
    
    // Share assistant with selected users
    async function handleShare() {
        if (!browser || !token || !assistant?.id || selectedUsers.length === 0) return;
        
        loading = true;
        errorMessage = '';
        successMessage = '';
        
        try {
            const apiUrl = getApiUrl('/creator/lamb/assistant-sharing/share');
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    assistant_id: assistant.id,
                    user_ids: selectedUsers
                })
            });
            
            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.detail || 'Failed to share assistant');
            }
            
            const result = await response.json();
            successMessage = $_('share_success', { values: { count: result.shared_count } }) || 
                           `Successfully shared with ${result.shared_count} user(s)`;
            
            // Reload shared users and clear selection
            await loadSharedUsers();
            selectedUsers = [];
            
            // Clear success message after 3 seconds
            setTimeout(() => { successMessage = ''; }, 3000);
        } catch (error) {
            console.error('Error sharing assistant:', error);
            errorMessage = error.message || ($_('error_sharing') || 'Error sharing assistant');
        } finally {
            loading = false;
        }
    }
    
    // Unshare assistant from specific user
    async function handleUnshare(userId) {
        if (!browser || !token || !assistant?.id) return;
        
        loading = true;
        errorMessage = '';
        successMessage = '';
        
        try {
            const apiUrl = getApiUrl('/creator/lamb/assistant-sharing/unshare');
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    assistant_id: assistant.id,
                    user_ids: [userId]
                })
            });
            
            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.detail || 'Failed to unshare assistant');
            }
            
            successMessage = $_('unshare_success') || 'Successfully removed access';
            
            // Reload shared users
            await loadSharedUsers();
            
            // Clear success message after 3 seconds
            setTimeout(() => { successMessage = ''; }, 3000);
        } catch (error) {
            console.error('Error unsharing assistant:', error);
            errorMessage = error.message || ($_('error_unsharing') || 'Error removing access');
        } finally {
            loading = false;
        }
    }
    
    // Toggle checkbox for user selection
    function toggleUserSelection(userId) {
        if (selectedUsers.includes(userId)) {
            selectedUsers = selectedUsers.filter(id => id !== userId);
        } else {
            selectedUsers = [...selectedUsers, userId];
        }
    }
    
    // Toggle LTI users visibility
    async function toggleLtiUsers() {
        showLtiUsers = !showLtiUsers;
        if (showLtiUsers && ltiUsers.length === 0) {
            await loadLtiUsers();
        }
    }
</script>

<div class="flex w-full max-w-3xl flex-col gap-5">
    {#if checkingPermission}
        <p class="flex items-center gap-2 text-sm text-muted" role="status"><Spinner />{$_('checking_permissions') || 'Checking permissions...'}</p>
    {:else if !canShare}
        <Alert tone="warn">{$_('sharing_not_enabled') || 'Sharing is not enabled for your organization'}</Alert>
    {:else}
        {#if successMessage}
            <Alert tone="success">{successMessage}</Alert>
        {/if}
        {#if errorMessage}
            <Alert tone="danger">{errorMessage}</Alert>
        {/if}

        <Card title={$_('current_shares') || 'Current Shares'} padded={false}>
            {#if loading && sharedUsers.length === 0}
                <p class="flex items-center gap-2 border-t border-line px-5 py-4 text-sm text-muted" role="status"><Spinner />{$_('common.loading', { default: 'Loading...' })}</p>
            {:else if sharedUsers.length === 0}
                <p class="border-t border-line px-5 py-4 text-sm text-muted">{$_('no_shares_yet') || 'This assistant is not shared with anyone yet'}</p>
            {:else}
                <ul class="border-t border-line">
                    {#each sharedUsers as share (share.user_id)}
                        <li class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-5 py-3 last:border-b-0">
                            <div class="min-w-0">
                                <div class="truncate text-sm font-semibold text-ink">{share.user_name}</div>
                                <div class="truncate text-sm text-muted">{share.user_email}</div>
                            </div>
                            <div class="flex shrink-0 items-center gap-3">
                                <span class="text-xs text-muted tabular-nums" title={$_('shared_at') || 'Shared At'}>{new Date(share.shared_at * 1000).toLocaleDateString()}</span>
                                <Button size="sm" onclick={() => handleUnshare(share.user_id)} disabled={loading}>{$_('remove') || 'Remove'}</Button>
                            </div>
                        </li>
                    {/each}
                </ul>
            {/if}
        </Card>

        <Card title={$_('share_with_users') || 'Share with Organization Users'} padded={false}>
            {#if loadingUsers}
                <p class="flex items-center gap-2 border-t border-line px-5 py-4 text-sm text-muted" role="status"><Spinner />{$_('common.loading', { default: 'Loading...' })}</p>
            {:else if organizationUsers.length === 0}
                <p class="border-t border-line px-5 py-4 text-sm text-muted">{$_('no_users_to_share') || 'No other users in your organization'}</p>
            {:else}
                <div class="max-h-96 overflow-y-auto border-t border-line">
                    {#each organizationUsers as user (user.id)}
                        {@const isAlreadyShared = sharedUsers.some(s => s.user_id === user.id)}
                        <label class="flex items-center gap-3 border-b border-line px-5 py-2.5 last:border-b-0 {isAlreadyShared ? '' : 'cursor-pointer hover:bg-canvas'}">
                            <input
                                type="checkbox"
                                class="rounded border-line text-accent focus:ring-accent"
                                checked={selectedUsers.includes(user.id)}
                                disabled={isAlreadyShared || loading}
                                onchange={() => toggleUserSelection(user.id)}
                            />
                            <span class="min-w-0 flex-1">
                                <span class="block truncate text-sm font-semibold text-ink">{user.name}</span>
                                <span class="block truncate text-sm text-muted">{user.email}</span>
                            </span>
                            {#if user.user_type === 'end_user'}
                                <Badge>{$_('end_user') || 'End User'}</Badge>
                            {/if}
                            {#if isAlreadyShared}
                                <Badge tone="success">{$_('already_shared') || 'Already Shared'}</Badge>
                            {/if}
                        </label>
                    {/each}
                </div>
                {#if selectedUsers.length > 0}
                    <div class="flex justify-end border-t border-line px-5 py-3">
                        <Button variant="primary" onclick={handleShare} disabled={loading}>
                            {#if loading}<Spinner />{/if}
                            {$_('share_with_selected', { values: { count: selectedUsers.length } }) || `Share with ${selectedUsers.length} user(s)`}
                        </Button>
                    </div>
                {/if}
            {/if}
        </Card>

        {#if assistant?.published}
            <div class="flex flex-col gap-3">
                <Button class="self-start" onclick={toggleLtiUsers} aria-expanded={showLtiUsers}>
                    <Icon name={showLtiUsers ? 'chevronDown' : 'chevronRight'} size={15} />{$_('lti_users') || 'LTI Users'} <span class="font-medium text-muted tabular-nums">({ltiUsers.length})</span>
                </Button>
                {#if showLtiUsers}
                    {#if loading && ltiUsers.length === 0}
                        <p class="flex items-center gap-2 text-sm text-muted" role="status"><Spinner />{$_('common.loading', { default: 'Loading...' })}</p>
                    {:else if ltiUsers.length === 0}
                        <p class="text-sm text-muted">{$_('no_lti_users') || 'No LTI users have accessed this assistant yet'}</p>
                    {:else}
                        <ul class="rounded-xl border border-line bg-surface">
                            {#each ltiUsers as ltiUser (ltiUser.user_email)}
                                <li class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-5 py-3 last:border-b-0">
                                    <div class="min-w-0">
                                        <div class="truncate text-sm font-semibold text-ink">{ltiUser.user_display_name}</div>
                                        <div class="truncate text-sm text-muted">{ltiUser.user_email}</div>
                                    </div>
                                    <div class="flex shrink-0 items-center gap-3">
                                        <Badge>{ltiUser.user_role || 'student'}</Badge>
                                        <span class="text-xs text-muted tabular-nums" title={$_('first_access') || 'First Access'}>{new Date(ltiUser.created_at * 1000).toLocaleDateString()}</span>
                                    </div>
                                </li>
                            {/each}
                        </ul>
                    {/if}
                {/if}
            </div>
        {/if}
    {/if}
</div>
