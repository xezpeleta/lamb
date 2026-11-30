<script>
    import { onMount, onDestroy } from 'svelte';
    import { user } from '$lib/stores/userStore';
    import Pagination from '$lib/components/common/Pagination.svelte';
    import * as adminService from '$lib/services/adminService';
    import { processListData } from '$lib/utils/listHelpers';
    import { getLambApiUrl } from '$lib/config';
    import UserForm from '$lib/components/admin/shared/UserForm.svelte';
    import ChangePasswordModal from '$lib/components/admin/shared/ChangePasswordModal.svelte';
    import UserActionModal from '$lib/components/admin/shared/UserActionModal.svelte';
    import { beginTakeover } from '$lib/session/takeover';
    import { takeoverText, fill } from '$lib/utils/takeoverText';
    import { locale as takeoverLocale } from 'svelte-i18n';
    import { _ } from '$lib/i18n';
    import { Alert, Badge, Button, Field, Icon, inputClass, tableClass } from '$lib/ui';
    import { axios, getApiUrl, getAuthToken, useTimeouts, checkClass } from '../orgAdminApi.js';
    import { sectionHead, loadingLine } from './sectionParts.svelte';

    /**
     * The users of an organization. The page header's "Create User" button calls `openCreateUserModal`.
     * @type {{ org: string }}
     */
    let { org } = $props();

    // The signed-in user, to keep administrators from disabling or selecting themselves.
    let userData = $derived($user);

    // Track mount status so async fetches that resolve after the user
    // navigates away don't write state to a destroyed component. (#353, M4)
    let isMounted = true;
    onDestroy(() => {
        isMounted = false;
    });
    const later = useTimeouts();

    // User management state
    /** @type {any[]} */
    let orgUsers = $state([]); // All users (unfiltered)
    /** @type {any[]} */
    let displayUsers = $state([]); // Filtered/paginated users for display
    let isLoadingUsers = $state(false);
    /** @type {string | null} */
    let usersError = $state(null);
    
    // Pagination state for users
    let usersPage = $state(1);
    let usersPerPage = $state(25);
    let usersTotalPages = $state(1);
    let usersTotalItems = $state(0);
    
    // Filter state for users
    let usersSearchQuery = $state('');
    let usersFilterUserType = $state('all'); // 'all', 'creator', 'lti_creator', 'end_user'
    let usersFilterStatus = $state('all'); // 'all', 'enabled', 'disabled'
    let usersSortBy = $state('id'); // 'id', 'name', 'email'
    let usersSortOrder = $state('asc'); // 'asc', 'desc'
    
    // Bulk selection state
    let selectedUsers = $state(/** @type {number[]} */ ([]));

    // Create user modal state
    let isCreateUserModalOpen = $state(false);
    let newUser = $state({
        email: '',
        name: '',
        password: '',
        enabled: undefined,
        user_type: '' // 'creator' or 'end_user'
    });
    let isCreatingUser = $state(false);
    /** @type {string | null} */
    let createUserError = $state(null);
    let createUserSuccess = $state(false);

    // Change password modal state
    let isChangePasswordModalOpen = $state(false);
    let passwordChangeData = $state({
        user_id: null,
        user_name: '',
        user_email: '',
        new_password: ''
    });
    let isChangingPassword = $state(false);
    /** @type {string | null} */
    let changePasswordError = $state(null);
    let changePasswordSuccess = $state(false);

    // Delete user modal state (now used for disable)
    let isDeleteUserModalOpen = $state(false);
    let userToDelete = $state(null);
    let isDeletingUser = $state(false);
    /** @type {string | null} */
    let deleteUserError = $state(null);
    
    // Single user enable/disable modal states
    let showSingleUserDisableModal = $state(false);
    let showSingleUserEnableModal = $state(false);
    /** @type {any} */
    let userToToggle = $state(null);
    let isTogglingUser = $state(false);
    /** @type {string | null} */
    let toggleUserError = $state(null);
    
    // Bulk enable/disable modal states
    let isBulkDisableModalOpen = $state(false);
    let isBulkEnableModalOpen = $state(false);
    let isBulkProcessing = $state(false);
    /** @type {string | null} */
    let bulkActionError = $state(null);

    // User management functions
    async function fetchUsers() {
        if (isLoadingUsers) {
            console.log("Already loading users, skipping duplicate request");
            return;
        }

        console.log("Fetching organization users...");
        isLoadingUsers = true;
        usersError = null;

        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = org 
                ? getApiUrl(`/org-admin/users?org=${org}`)
                : getApiUrl('/org-admin/users');
            console.log(`Fetching users from: ${apiUrl}`);

            const response = await axios.get(apiUrl, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (!isMounted) return;
            console.log('Users API Response:', response.data);
            orgUsers = response.data || [];
            console.log(`Fetched ${orgUsers.length} users`);
            applyUsersFilters(); // Apply filters and pagination
        } catch (err) {
            if (!isMounted) return;
            if (err instanceof Error && err.message.startsWith('Session expired')) return;
            console.error('Error fetching users:', err);
            if (axios.isAxiosError(err) && err.response?.status === 403) {
                usersError = 'Access denied. Organization admin privileges required.';
            } else if (axios.isAxiosError(err) && err.response?.data?.detail) {
                usersError = err.response.data.detail;
            } else if (err instanceof Error) {
                usersError = err.message;
            } else {
                usersError = 'An unknown error occurred while fetching users.';
            }
            orgUsers = [];
        } finally {
            if (isMounted) isLoadingUsers = false;
        }
    }
    
    // Apply filters, sorting, and pagination to users
    function applyUsersFilters() {
        // Build filters object
        /** @type {Record<string, any>} */
        const filters = {};
        
        // Filter by user type
        if (usersFilterUserType !== 'all') {
            if (usersFilterUserType === 'lti_creator') {
                filters.auth_provider = 'lti_creator';
            } else if (usersFilterUserType === 'creator') {
                // Regular creators (not LTI)
                filters.user_type = 'creator';
                filters.exclude_auth_provider = 'lti_creator';
            } else {
                filters.user_type = usersFilterUserType;
            }
        }
        
        // Filter by enabled status
        if (usersFilterStatus === 'enabled') {
            filters.enabled = true;
        } else if (usersFilterStatus === 'disabled') {
            filters.enabled = false;
        }
        
        /** @type {any} */
        let result = processListData(orgUsers, {
            search: usersSearchQuery,
            searchFields: ['name', 'email'],
            filters: filters,
            sortBy: usersSortBy,
            sortOrder: usersSortOrder,
            page: usersPage,
            itemsPerPage: usersPerPage
        });
        
        displayUsers = result.items.map((/** @type {any} */ u) => ({...u, selected: selectedUsers.includes(u.id)}));
        usersTotalItems = result.filteredCount;
        usersTotalPages = result.totalPages;
        usersPage = result.currentPage;
    }
    
    // Users filter/sort/pagination event handlers
    function handleUsersSearchChange() {
        usersPage = 1;
        applyUsersFilters();
    }
    
    function handleUsersFilterChange() {
        usersPage = 1;
        applyUsersFilters();
    }
    
    function handleUsersSortChange() {
        applyUsersFilters();
    }
    
    function handleUsersPageChange(event) {
        usersPage = event.detail.page;
        applyUsersFilters();
    }
    
    function handleUsersPerPageChange(event) {
        usersPerPage = event.detail.itemsPerPage;
        usersPage = 1;
        applyUsersFilters();
    }
    
    // Sync selectedUsers with user.selected checkboxes
    $effect(() => {
        if (displayUsers && displayUsers.length > 0) {
            selectedUsers = displayUsers.filter(u => u.selected).map(u => u.id);
        }
    });

    // Create user functions
    export function openCreateUserModal() {
        newUser = {
            email: '',
            name: '',
            password: '',
            enabled: undefined,
            user_type: ''
        };
        createUserError = null;
        createUserSuccess = false;
        isCreateUserModalOpen = true;
    }

    // User enable/disable functions - show modal first
    function toggleUserStatus(user) {
        // Prevent users from disabling themselves
        if (userData && userData.email === user.email && !user.enabled === false) {
            return;
        }
        
        userToToggle = user;
        toggleUserError = null;
        
        if (user.enabled) {
            showSingleUserDisableModal = true;
        } else {
            showSingleUserEnableModal = true;
        }
    }
    
    async function confirmToggleUserEnable() {
        if (!userToToggle) return;
        
        isTogglingUser = true;
        toggleUserError = null;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = getApiUrl(`/org-admin/users/${userToToggle.id}?org=${org}`);
            console.log(`Enabling user ${userToToggle.email} at: ${apiUrl}`);

            const response = await axios.put(apiUrl, {
                enabled: true
            }, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            console.log('User enable response:', response.data);

            // Refresh the users list from the server
            await fetchUsers();
            
            showSingleUserEnableModal = false;
            userToToggle = null;

        } catch (err) {
            console.error('Error enabling user:', err);
            
            let errorMessage = 'Failed to enable user.';
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                errorMessage = err.response.data.detail;
            } else if (err instanceof Error) {
                errorMessage = err.message;
            }
            
            toggleUserError = errorMessage;
        } finally {
            isTogglingUser = false;
        }
    }
    
    async function confirmToggleUserDisable() {
        if (!userToToggle) return;
        
        isTogglingUser = true;
        toggleUserError = null;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = getApiUrl(`/org-admin/users/${userToToggle.id}?org=${org}`);
            console.log(`Disabling user ${userToToggle.email} at: ${apiUrl}`);

            const response = await axios.put(apiUrl, {
                enabled: false
            }, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            console.log('User disable response:', response.data);

            // Refresh the users list from the server
            await fetchUsers();
            
            showSingleUserDisableModal = false;
            userToToggle = null;

        } catch (err) {
            console.error('Error disabling user:', err);
            
            let errorMessage = 'Failed to disable user.';
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                errorMessage = err.response.data.detail;
            } else if (err instanceof Error) {
                errorMessage = err.message;
            }
            
            toggleUserError = errorMessage;
        } finally {
            isTogglingUser = false;
        }
    }
    
    function closeSingleUserModal() {
        showSingleUserDisableModal = false;
        showSingleUserEnableModal = false;
        userToToggle = null;
        toggleUserError = null;
    }

    // --- Sharing Permission Functions ---
    
    /** What kind of account a user has, as the User Type column shows it. @param {any} user */
    function userTypeLabel(user) {
        if (user.auth_provider === 'lti_creator') return 'LTI Creator';
        if (user.user_type === 'end_user') return 'End User';
        return 'Creator';
    }

    function getUserCanShare(user) {
        // Get user's can_share permission from user_config
        const config = user.user_config || {};
        const userConfig = typeof config === 'string' ? JSON.parse(config || '{}') : config;
        return userConfig.can_share !== false; // Default to true
    }

    async function toggleUserSharingPermission(user, canShare) {
        // Toggle user's ability to share assistants (admin only)
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found');
            }

            const response = await axios.put(
                `${getLambApiUrl(`/creator/lamb/assistant-sharing/user-permission/${user.id}`)}?can_share=${canShare}`,
                {},
                {
                    headers: {
                        'Authorization': `Bearer ${token}`
                    }
                }
            );

            console.log('Updated user sharing permission:', response.data);

            // Update local state directly — no need to reload all users
            const userIndex = orgUsers.findIndex(u => u.id === user.id);
            if (userIndex !== -1) {
                const config = orgUsers[userIndex].user_config || {};
                const userConfig = typeof config === 'string' ? JSON.parse(config || '{}') : config;
                userConfig.can_share = canShare;
                orgUsers[userIndex].user_config = userConfig;
                orgUsers = [...orgUsers]; // Trigger Svelte reactivity
            }

        } catch (err) {
            console.error('Error updating sharing permission:', err);
            
            let errorMessage = 'Failed to update sharing permission.';
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                errorMessage = err.response.data.detail;
            } else if (err instanceof Error) {
                errorMessage = err.message;
            }
            
            console.error(errorMessage);
            // Local state wasn't modified, so the checkbox naturally stays at its previous value.
            // No need to reload — just show the error.
        }
    }
    
    // Bulk enable/disable functions
    function openBulkDisableModal() {
        if (selectedUsers.length === 0) return;
        isBulkDisableModalOpen = true;
        bulkActionError = null;
    }
    
    function closeBulkDisableModal() {
        isBulkDisableModalOpen = false;
        bulkActionError = null;
    }
    
    function openBulkEnableModal() {
        if (selectedUsers.length === 0) return;
        isBulkEnableModalOpen = true;
        bulkActionError = null;
    }
    
    function closeBulkEnableModal() {
        isBulkEnableModalOpen = false;
        bulkActionError = null;
    }
    
    async function confirmBulkDisable() {
        if (selectedUsers.length === 0) return;
        
        isBulkProcessing = true;
        bulkActionError = null;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found');
            }
            
            const result = await adminService.disableUsersBulk(token, selectedUsers);
            
            if (result.success) {
                console.log(`Bulk disable: ${result.disabled} users disabled`);
                // Refresh user list
                await fetchUsers();
                // Clear selection
                selectedUsers = [];
                closeBulkDisableModal();
            } else {
                throw new Error(result.message || 'Bulk disable failed');
            }
        } catch (err) {
            console.error('Error in bulk disable:', err);
            bulkActionError = err instanceof Error ? err.message : 'Failed to disable users';
        } finally {
            isBulkProcessing = false;
        }
    }
    
    async function confirmBulkEnable() {
        if (selectedUsers.length === 0) return;
        
        isBulkProcessing = true;
        bulkActionError = null;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found');
            }
            
            const result = await adminService.enableUsersBulk(token, selectedUsers);
            
            if (result.success) {
                console.log(`Bulk enable: ${result.enabled} users enabled`);
                // Refresh user list
                await fetchUsers();
                // Clear selection
                selectedUsers = [];
                closeBulkEnableModal();
            } else {
                throw new Error(result.message || 'Bulk enable failed');
            }
        } catch (err) {
            console.error('Error in bulk enable:', err);
            bulkActionError = err instanceof Error ? err.message : 'Failed to enable users';
        } finally {
            isBulkProcessing = false;
        }
    }

    // User delete function
    function openDeleteUserModal(user) {
        // Prevent users from deleting themselves
        if (userData && userData.email === user.email) {
            return;
        }
        
        userToDelete = user;
        deleteUserError = null;
        isDeleteUserModalOpen = true;
    }

    function closeDeleteUserModal() {
        isDeleteUserModalOpen = false;
        userToDelete = null;
        deleteUserError = null;
        isDeletingUser = false;
    }

    async function confirmDeleteUser() {
        // This function now DISABLES the user instead of deleting
        if (!userToDelete) return;

        isDeletingUser = true;
        deleteUserError = null;

        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = getApiUrl(`/org-admin/users/${userToDelete.id}`);
            console.log(`Disabling user ${userToDelete.email} at: ${apiUrl}`);

            // Update to disable the user instead of deleting
            const response = await axios.put(apiUrl, {
                enabled: false
            }, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            console.log('User disable response:', response.data);

            // Update the user in the local list
            const userIndex = orgUsers.findIndex(u => u.id === userToDelete.id);
            if (userIndex !== -1) {
                orgUsers[userIndex].enabled = false;
                orgUsers = [...orgUsers]; // Trigger reactivity
                applyUsersFilters(); // Re-apply filters
            }

            // Close modal
            closeDeleteUserModal();

        } catch (err) {
            console.error('Error disabling user:', err);
            
            let errorMessage = 'Failed to disable user.';
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                errorMessage = err.response.data.detail;
            } else if (err instanceof Error) {
                errorMessage = err.message;
            }
            
            deleteUserError = errorMessage;
        } finally {
            isDeletingUser = false;
        }
    }

    // NOTE: Bulk enable/disable actions now use modal-based approach
    // See openBulkEnableModal/openBulkDisableModal and confirmBulkEnable/confirmBulkDisable

    function closeCreateUserModal() {
        isCreateUserModalOpen = false;
        createUserError = null;
        createUserSuccess = false;
    }

    // Change password functions
    function openChangePasswordModal(user) {
        passwordChangeData = {
            user_id: user.id,
            user_name: user.name,
            user_email: user.email,
            new_password: ''
        };
        changePasswordError = null;
        changePasswordSuccess = false;
        isChangePasswordModalOpen = true;
    }

    function closeChangePasswordModal() {
        isChangePasswordModalOpen = false;
        changePasswordError = null;
        changePasswordSuccess = false;
    }

    async function handleChangePassword(e) {
        e.preventDefault();

        // Basic form validation
        if (!passwordChangeData.new_password) {
            changePasswordError = 'Please enter a new password.';
            return;
        }

        if (passwordChangeData.new_password.length < 8) {
            changePasswordError = 'Password should be at least 8 characters.';
            return;
        }

        changePasswordError = null;
        isChangingPassword = true;

        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = getApiUrl(`/org-admin/users/${passwordChangeData.user_id}/password?org=${org}`);
            console.log(`Changing password for user ${passwordChangeData.user_email} at: ${apiUrl}`);

            const response = await axios.post(apiUrl, {
                new_password: passwordChangeData.new_password
            }, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            console.log('Change password response:', response.data);

            changePasswordSuccess = true;
            // Wait 1.5 seconds to show success message, then close modal
            later(() => {
                closeChangePasswordModal();
            }, 1500);

        } catch (err) {
            console.error('Error changing password:', err);

            let errorMessage = 'Failed to change password.';
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                errorMessage = err.response.data.detail;
            } else if (err instanceof Error) {
                errorMessage = err.message;
            }

            changePasswordError = errorMessage;
        } finally {
            isChangingPassword = false;
        }
    }

    /**
     * @param {SubmitEvent} e
     */
    async function handleCreateUser(e) {
        e.preventDefault();

        // Read values directly from DOM via FormData (more reliable with automated testing)
        const form = /** @type {HTMLFormElement} */ (e.target);
        const formDataObj = new FormData(form);
        const email = /** @type {string} */ (formDataObj.get('email') || '').toString().trim();
        const name = /** @type {string} */ (formDataObj.get('name') || '').toString().trim();
        const password = /** @type {string} */ (formDataObj.get('password') || '').toString();
        const userType = /** @type {string} */ (formDataObj.get('user_type') || 'creator').toString();
        const enabled = formDataObj.get('enabled') === 'on';

        // Basic form validation
        if (!email || !name || !password) {
            createUserError = 'Please fill in all required fields.';
            return;
        }

        if (!email.includes('@')) {
            createUserError = 'Please enter a valid email address.';
            return;
        }

        createUserError = null;
        isCreatingUser = true;

        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = getApiUrl(`/org-admin/users?org=${org}`);
            console.log(`Creating user at: ${apiUrl}`);

            const response = await axios.post(apiUrl, {
                email: email,
                name: name,
                password: password,
                enabled: enabled,
                user_type: userType
            }, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            console.log('Create user response:', response.data);

            createUserSuccess = true;
            // Wait 1.5 seconds to show success message, then close modal and refresh list
            later(() => {
                closeCreateUserModal();
                fetchUsers(); // Refresh the users list
            }, 1500);

        } catch (err) {
            console.error('Error creating user:', err);
            if (axios.isAxiosError(err) && err.response?.status === 403) {
                createUserError = 'Access denied. Organization admin privileges required.';
            } else if (axios.isAxiosError(err) && err.response?.data?.detail) {
                createUserError = err.response.data.detail;
            } else if (err instanceof Error) {
                createUserError = err.message;
            } else {
                createUserError = 'An unknown error occurred while creating user.';
            }
        } finally {
            isCreatingUser = false;
        }
    }

    // The signed-in admin, to leave "act as" off their own row of the users table.
    const ownEmail = $derived($user.email);

    /**
     * Act as a creator to give support (#523). The server decides who may act as whom.
     * @param {any} target
     */
    async function actAs(target) {
        const t = takeoverText($takeoverLocale);
        if (!window.confirm(fill(t.confirm, { name: target.name || target.email }))) return;
        try {
            await beginTakeover(target.id);
        } catch (err) {
            window.alert(fill(t.failed, { reason: err instanceof Error ? err.message : String(err) }));
        }
    }

    let usersFiltered = $derived(!!usersSearchQuery || usersFilterUserType !== 'all' || usersFilterStatus !== 'all');

    onMount(() => {
        fetchUsers();
    });
</script>

<div class="flex flex-wrap items-end justify-between gap-3">
    {@render sectionHead('Manage Users', '')}
    <p class="text-sm text-muted tabular-nums">{usersTotalItems} users total</p>
</div>

{#if usersError}
    <Alert tone="danger">{usersError}</Alert>
{/if}

<div class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_11rem]">
    <Field id="users-search" label="Search">
        <input id="users-search" type="text" placeholder="Search by name or email..." bind:value={usersSearchQuery} oninput={handleUsersSearchChange} class={inputClass} />
    </Field>
    <Field id="filter-user-type" label="User Type">
        <select id="filter-user-type" bind:value={usersFilterUserType} onchange={handleUsersFilterChange} class={inputClass}>
            <option value="all">All Types</option>
            <option value="creator">Creator</option>
            <option value="lti_creator">LTI Creator</option>
            <option value="end_user">End User</option>
        </select>
    </Field>
    <Field id="filter-status" label="Status">
        <select id="filter-status" bind:value={usersFilterStatus} onchange={handleUsersFilterChange} class={inputClass}>
            <option value="all">All Statuses</option>
            <option value="enabled">Enabled</option>
            <option value="disabled">Disabled</option>
        </select>
    </Field>
</div>

{#if isLoadingUsers}
    {@render loadingLine('Loading users...')}
{:else}
    {#if selectedUsers.length > 0}
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-sunken px-4 py-2">
            <span class="text-sm font-semibold text-ink tabular-nums">{selectedUsers.length} user{selectedUsers.length > 1 ? 's' : ''} selected</span>
            <div class="flex flex-wrap gap-2">
                <Button size="sm" onclick={openBulkDisableModal}>Disable Selected</Button>
                <Button size="sm" onclick={openBulkEnableModal}>Enable Selected</Button>
                <Button size="sm" variant="ghost" onclick={() => { displayUsers.forEach(u => u.selected = false); selectedUsers = []; }}>Clear</Button>
            </div>
        </div>
    {/if}

    <div class={tableClass.wrap}>
        <table class={tableClass.table}>
            <thead>
                <tr>
                    <th scope="col" class="{tableClass.th} w-10">
                        <input
                            type="checkbox"
                            aria-label={$_('orgAdmin.users.selectAll', { default: 'Select all users' })}
                            checked={selectedUsers.length > 0 && selectedUsers.length === displayUsers.filter(u => !(userData && userData.email === u.email)).length}
                            onchange={(e) => {
                                const checked = /** @type {HTMLInputElement} */ (e.target)?.checked;
                                displayUsers = displayUsers.map(u => {
                                    // Don't allow selection of current user
                                    if (userData && userData.email === u.email) {
                                        return u;
                                    }
                                    return {...u, selected: checked};
                                });
                            }}
                            class={checkClass}
                        />
                    </th>
                    <th scope="col" class={tableClass.th}>Name <span class="font-medium">/ Email</span></th>
                    <th scope="col" class="{tableClass.th} hidden lg:table-cell">User Type</th>
                    <th scope="col" class="{tableClass.th} hidden sm:table-cell">Status</th>
                    <th scope="col" class={tableClass.th}>Can Share</th>
                    <th scope="col" class="{tableClass.th} text-right">Actions</th>
                </tr>
            </thead>
            <tbody>
                {#if displayUsers.length === 0}
                    <tr class="border-t border-line">
                        <td colspan="6" class="px-4 py-10 text-center text-sm text-muted">
                            {#if usersFiltered}
                                No users match your filters. Try adjusting the search or filters.
                            {:else}
                                No users found in your organization.
                            {/if}
                        </td>
                    </tr>
                {:else}
                    {#each displayUsers as row (row.id)}
                        {@const isSelf = userData && userData.email === row.email}
                        <tr class="{tableClass.tr} {row.selected ? 'bg-canvas' : ''}">
                            <td class={tableClass.td}>
                                <input
                                    type="checkbox"
                                    aria-label={$_('orgAdmin.users.selectOne', { default: 'Select {name}', values: { name: row.name || row.email } })}
                                    bind:checked={row.selected}
                                    disabled={isSelf}
                                    class="{checkClass} disabled:opacity-50"
                                />
                            </td>
                            <td class={tableClass.td}>
                                <div class="font-semibold break-words text-ink">{row.name || '-'}</div>
                                <div class="text-xs [overflow-wrap:anywhere] text-muted">
                                    {row.email}
                                    {#if isSelf}<span>(You)</span>{/if}
                                </div>
                                <!-- Type and status have their own columns on wider screens. -->
                                <div class="text-xs text-muted lg:hidden">
                                    {userTypeLabel(row)}<span class="sm:hidden">{' · '}{row.enabled ? 'Enabled' : 'Disabled'}</span>
                                </div>
                            </td>
                            <td class="{tableClass.td} hidden whitespace-nowrap lg:table-cell">
                                {#if row.auth_provider === 'lti_creator'}
                                    <Badge>LTI Creator</Badge>
                                {:else if row.user_type === 'end_user'}
                                    <Badge>End User</Badge>
                                {:else}
                                    <Badge>Creator</Badge>
                                {/if}
                            </td>
                            <td class="{tableClass.td} hidden whitespace-nowrap sm:table-cell">
                                <Badge tone={row.enabled ? 'success' : 'neutral'} dot>{row.enabled ? 'Enabled' : 'Disabled'}</Badge>
                            </td>
                            <td class={tableClass.td}>
                                <label class="relative inline-flex cursor-pointer items-center">
                                    <input
                                        type="checkbox"
                                        class="peer sr-only"
                                        aria-label={$_('orgAdmin.users.canShareFor', { default: 'Can Share: {name}', values: { name: row.name || row.email } })}
                                        checked={getUserCanShare(row)}
                                        onchange={(e) => toggleUserSharingPermission(row, /** @type {HTMLInputElement} */ (e.target)?.checked)}
                                    />
                                    <div class="h-5 w-9 rounded-full bg-line transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-surface after:transition-transform after:content-[''] peer-checked:after:translate-x-4"></div>
                                </label>
                            </td>
                            <td class={tableClass.td}>
                                <div class="flex flex-wrap justify-end gap-1 sm:flex-nowrap">
                                    {#if row.auth_provider !== 'lti_creator'}
                                        <Button variant="ghost" size="sm" iconOnly title="Change Password" aria-label="Change Password for {row.name}" onclick={() => openChangePasswordModal(row)}>
                                            <Icon name="key" size={15} />
                                        </Button>
                                    {/if}
                                    {#if row.email !== ownEmail}
                                        <Button variant="ghost" size="sm" iconOnly title={takeoverText($takeoverLocale).actAsTitle} aria-label={`${takeoverText($takeoverLocale).actAs} ${row.name || row.email}`} onclick={() => actAs(row)}>
                                            <Icon name="user" size={15} />
                                        </Button>
                                    {/if}
                                    {#if !isSelf}
                                        {#if row.enabled}
                                            <Button variant="ghost" size="sm" iconOnly title="Disable User" aria-label="Disable {row.name}" onclick={() => toggleUserStatus(row)}><Icon name="lock" size={15} /></Button>
                                        {:else}
                                            <Button variant="ghost" size="sm" iconOnly title="Enable User" aria-label="Enable {row.name}" onclick={() => toggleUserStatus(row)}><Icon name="check" size={15} /></Button>
                                        {/if}
                                    {/if}
                                </div>
                            </td>
                        </tr>
                    {/each}
                {/if}
            </tbody>
        </table>
    </div>

    {#if usersTotalPages > 1}
        <Pagination
            currentPage={usersPage}
            totalPages={usersTotalPages}
            on:pageChange={handleUsersPageChange}
            itemsPerPage={usersPerPage}
            itemsPerPageOptions={[10, 25, 50, 100]}
            on:itemsPerPageChange={handleUsersPerPageChange}
        />
    {/if}
{/if}

<!-- Create User Modal (Shared Component) -->
<UserForm
    isOpen={isCreateUserModalOpen}
    isSuperAdmin={false}
    {newUser}
    isCreating={isCreatingUser}
    error={createUserError}
    success={createUserSuccess}
    onSubmit={handleCreateUser}
    onClose={closeCreateUserModal}
    onUserChange={(user) => { newUser = user; }}
/>

<!-- Change Password Modal (Shared Component) -->
<ChangePasswordModal
    isOpen={isChangePasswordModalOpen}
    userName={passwordChangeData.user_name}
    userEmail={passwordChangeData.user_email}
    newPassword={passwordChangeData.new_password}
    isChanging={isChangingPassword}
    error={changePasswordError}
    success={changePasswordSuccess}
    onSubmit={handleChangePassword}
    onClose={closeChangePasswordModal}
    onPasswordChange={(pwd) => { passwordChangeData.new_password = pwd; }}
/>

<!-- Disable User Modal - from delete button (Shared Component) -->
<UserActionModal
    isOpen={isDeleteUserModalOpen && userToDelete !== null}
    action="disable"
    isBulk={false}
    targetUser={userToDelete}
    isProcessing={isDeletingUser}
    error={deleteUserError}
    onConfirm={confirmDeleteUser}
    onClose={closeDeleteUserModal}
/>

<!-- Single User Disable Modal - from toggle (Shared Component) -->
<UserActionModal
    isOpen={showSingleUserDisableModal && userToToggle !== null}
    action="disable"
    isBulk={false}
    targetUser={userToToggle}
    isProcessing={isTogglingUser}
    error={toggleUserError}
    onConfirm={confirmToggleUserDisable}
    onClose={closeSingleUserModal}
/>

<!-- Single User Enable Modal - from toggle (Shared Component) -->
<UserActionModal
    isOpen={showSingleUserEnableModal && userToToggle !== null}
    action="enable"
    isBulk={false}
    targetUser={userToToggle}
    isProcessing={isTogglingUser}
    error={toggleUserError}
    onConfirm={confirmToggleUserEnable}
    onClose={closeSingleUserModal}
/>

<!-- Bulk Disable Users Modal (Shared Component) -->
<UserActionModal
    isOpen={isBulkDisableModalOpen}
    action="disable"
    isBulk={true}
    selectedCount={selectedUsers.length}
    isProcessing={isBulkProcessing}
    error={bulkActionError}
    onConfirm={confirmBulkDisable}
    onClose={closeBulkDisableModal}
/>

<!-- Bulk Enable Users Modal (Shared Component) -->
<UserActionModal
    isOpen={isBulkEnableModalOpen}
    action="enable"
    isBulk={true}
    selectedCount={selectedUsers.length}
    isProcessing={isBulkProcessing}
    error={bulkActionError}
    onConfirm={confirmBulkEnable}
    onClose={closeBulkEnableModal}
/>
