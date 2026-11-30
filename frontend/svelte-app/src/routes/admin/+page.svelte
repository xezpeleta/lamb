<script>
    import { onMount, onDestroy } from 'svelte';
    import { browser } from '$app/environment';
    import { page } from '$app/stores'; // Import page store to read URL params
    import { goto } from '$app/navigation';
    import { base } from '$app/paths';
    import { _ } from '$lib/i18n'; // Assuming i18n setup
    import axios from 'axios';
    import { getApiUrl, getConfig } from '$lib/config';
    import { user } from '$lib/stores/userStore'; // Import user store for auth token
    import * as adminService from '$lib/services/adminService'; // Import admin service for bulk operations
    import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
    import NotificationModal from '$lib/components/modals/NotificationModal.svelte';
    
    // Import filtering/pagination components
    import Pagination from '$lib/components/common/Pagination.svelte';
    import FilterBar from '$lib/components/common/FilterBar.svelte';
    import { processListData } from '$lib/utils/listHelpers';
    
    // Import admin components
    import AdminDashboard from '$lib/components/admin/AdminDashboard.svelte';
    import LtiAccessSettings from '$lib/components/admin/LtiAccessSettings.svelte';
    import UserDashboard from '$lib/components/UserDashboard.svelte';
    import UserForm from '$lib/components/admin/shared/UserForm.svelte';
    import ChangePasswordModal from '$lib/components/admin/shared/ChangePasswordModal.svelte';
    import UserActionModal from '$lib/components/admin/shared/UserActionModal.svelte';
    import { beginTakeover } from '$lib/session/takeover';
    import { takeoverText, fill } from '$lib/utils/takeoverText';
    import { locale as takeoverLocale } from 'svelte-i18n';
    import OrgForm from '$lib/components/admin/OrgForm.svelte';
    import Lti13Settings from '$lib/components/admin/Lti13Settings.svelte';
    import { Alert, Badge, Button, Card, Dialog, EmptyState, Field, Icon, PageHeader, Spinner, inputClass, tableClass } from '$lib/ui';

    // --- State Management ---
    /** @type {'dashboard' | 'users' | 'organizations' | 'lti-settings' | 'user-detail' | 'cost-management'} */
    let currentView = $state('dashboard'); // Default view is dashboard
    let localeLoaded = $state(true); // Assume loaded for now
    
    // Current user data for self-disable prevention
    /** @type {any} */
    let currentUserData = $state(null);

    // --- User Detail State ---
    /** @type {any} */
    let userDetailProfile = $state(null);
    let isLoadingUserDetail = $state(false);
    /** @type {string | null} */
    let userDetailError = $state(null);
    /** @type {number | null} */
    let userDetailId = $state(null);

    // --- Users Management State ---
    /** @type {Array<any>} */
    let allUsers = $state([]); // All users (fetched once)
    /** @type {Array<any>} */
    let displayUsers = $state([]); // Filtered/paginated users (for display)
    let isLoadingUsers = $state(false);
    /** @type {string | null} */
    let usersError = $state(null);
    
    // Users filtering state
    let usersSearch = $state('');
    let usersFilterType = $state('');
    let usersFilterEnabled = $state('');
    let usersFilterOrg = $state('');
    
    // Users sorting state
    let usersSortBy = $state('id');
    let usersSortOrder = $state('asc');
    
    // Users pagination state
    let usersPage = $state(1);
    let usersPerPage = $state(10);
    let usersTotalPages = $state(1);
    let usersTotalItems = $state(0);
    
    // Keep reference to users for table (will point to displayUsers)
    let users = $derived(displayUsers);
    
    // --- Bulk Selection State ---
    let selectedUsers = $state(/** @type {number[]} */ ([]));
    
    // Sync selectedUsers with user.selected checkboxes
    $effect(() => {
        if (users.length > 0) {
            selectedUsers = users.filter(u => u.selected).map(u => u.id);
        }
    });
    
    // --- Enable/Disable Confirmation Modals ---
    let showDisableConfirm = $state(false);
    let showEnableConfirm = $state(false);
    let actionType = $state(''); // 'single' or 'bulk'
    /** @type {any | null} */
    let targetUser = $state(null);

    // --- Notification Modal State ---
    /** @type {{ isOpen: boolean, title: string, message: string, variant: 'success' | 'error' | 'info' }} */
    let notification = $state({ isOpen: false, title: '', message: '', variant: 'success' });

    /**
     * Show a notification modal (replaces alert() calls)
     * @param {'success' | 'error' | 'info'} variant
     * @param {string} title
     * @param {string} message
     */
    function showNotification(variant, title, message) {
        notification = { isOpen: true, title, message, variant };
    }

    // --- Create User Modal State ---
    let isCreateUserModalOpen = $state(false);
    let newUser = $state({
        email: '',
        name: '',
        password: '',
        role: 'user', // Default role
        organization_id: null, // Default to no organization selected
        user_type: 'creator' // Default type: 'creator' or 'end_user'
    });
    let isCreatingUser = $state(false);
    /** @type {string | null} */
    let createUserError = $state(null);
    let createUserSuccess = $state(false);
    
    // --- Organizations for User Creation ---
    /** @type {Array<{id: number, name: string, slug: string, is_system: boolean}>} */
    let organizationsForUsers = $state([]);
    let isLoadingOrganizationsForUsers = $state(false);
    /** @type {string | null} */
    let organizationsForUsersError = $state(null);

    // --- Change Password Modal State ---
    let isChangePasswordModalOpen = $state(false);
    let passwordChangeData = $state({
        email: '',
        new_password: ''
    });
    let isChangingPassword = $state(false);
    /** @type {string | null} */
    let changePasswordError = $state(null);
    let changePasswordSuccess = $state(false);
    let selectedUserName = $state('');

    // --- Dashboard System Stats State ---
    /** @type {any | null} */
    let systemStats = $state(null);
    let isLoadingStats = $state(false);
    /** @type {string | null} */
    let statsError = $state(null);

    // --- Organizations Management State ---
    /** @type {Array<any>} */
    let organizations = $state([]);
    let isLoadingOrganizations = $state(false);
    /** @type {string | null} */
    let organizationsError = $state(null);
    
    // Delete organization modal state
    let showDeleteOrgModal = $state(false);
    /** @type {string | null} */
    let orgToDelete = $state(null);
    let isDeletingOrg = $state(false);

    // --- Create Organization Modal State ---
    // Note: Form state is now managed by OrgForm component
    let isCreateOrgModalOpen = $state(false);

    // --- View Organization Config Modal State ---
    let isViewConfigModalOpen = $state(false);
    /** @type {any | null} */
    let selectedOrg = $state(null);
    /** @type {any | null} */
    let selectedOrgConfig = $state(null);
    let isLoadingOrgConfig = $state(false);
    /** @type {string | null} */
    let configError = $state(null);

    // --- Organization Members Modal State ---
    let isMembersModalOpen = $state(false);
    /** @type {any | null} */
    let membersModalOrg = $state(null);
    /** @type {Array<any>} */
    let orgMembers = $state([]);
    let isLoadingMembers = $state(false);
    /** @type {string | null} */
    let membersError = $state(null);
    let isUpdatingRole = $state(false);
    /** @type {string | null} */
    let roleUpdateSuccess = $state(null);

    // --- Global LTI Settings State ---
    let ltiGlobalConfig = $state({ oauth_consumer_key: '', oauth_consumer_secret_masked: '', updated_at: null, source: 'environment' });
    let ltiGlobalForm = $state({ consumer_key: '', consumer_secret: '' });
    let isLoadingLtiGlobal = $state(false);
    let ltiGlobalError = $state(null);
    let ltiGlobalSuccess = $state(null);
    let showLtiSecret = $state(false);
    let ltiHasSecret = $derived(ltiGlobalConfig.oauth_consumer_secret_masked && ltiGlobalConfig.oauth_consumer_secret_masked !== '(not set)');
    let ltiCopied = $state('');
    
    // Dirty tracking for global LTI settings
    let ltiGlobalDirty = $derived.by(() => {
        if (!ltiHasSecret) {
            // First-time setup: dirty if either field has content
            return !!(ltiGlobalForm.consumer_key || ltiGlobalForm.consumer_secret);
        }
        // Existing config: dirty if key changed or secret entered
        return (
            ltiGlobalForm.consumer_key !== (ltiGlobalConfig.oauth_consumer_key || '') ||
            ltiGlobalForm.consumer_secret !== ''
        );
    });

    // Build the full LTI Launch URL from config
    let ltiLaunchUrl = $derived(() => {
        const config = getConfig();
        const server = config?.api?.lambServer || 'http://localhost:9099';
        return `${server.replace(/\/$/, '')}/lamb/v1/lti/launch`;
    });

    // --- Cost Management State ---
    /** @type {Array<any>} */
    let costData = $state([]);
    let isLoadingCostData = $state(false);
    /** @type {string | null} */
    let costDataError = $state(null);
    let costSearch = $state('');

    let filteredCostData = $derived(costData.filter(a => {
        if (!costSearch) return true;
        const q = costSearch.toLowerCase();
        return (
            (a.name || '').toLowerCase().includes(q) ||
            (a.owner || '').toLowerCase().includes(q) ||
            (a.organization_name || '').toLowerCase().includes(q) ||
            (a.model_name || '').toLowerCase().includes(q)
        );
    }));

    let costTotals = $derived({
        total_cost: costData.reduce((s, a) => s + (a.cost_usd || 0), 0),
        total_tokens: costData.reduce((s, a) => s + (a.total_tokens || 0), 0),
        prompt_tokens: costData.reduce((s, a) => s + (a.prompt_tokens || 0), 0),
        completion_tokens: costData.reduce((s, a) => s + (a.completion_tokens || 0), 0),
    });

    // --- Quota Edit Modal State ---
    /** @type {any | null} */
    let quotaEditAssistant = $state(null); // the assistant row being edited
    let quotaEditEnabled = $state(false);
    let quotaEditLimitStr = $state(''); // string representation of cost_limit_usd (empty = unlimited)
    let quotaEditAlertThresholdsStr = $state(''); // comma-separated percentage thresholds
    let isSavingQuota = $state(false);
    /** @type {string | null} */
    let quotaSaveError = $state(null);
    /** @type {string | null} */
    let quotaSaveSuccess = $state(null);

    /** @param {any} assistant */
    function openQuotaEditModal(assistant) {
        quotaEditAssistant = assistant;
        quotaEditEnabled = !!assistant.quota_enabled;
        quotaEditLimitStr = assistant.cost_limit_usd != null ? String(assistant.cost_limit_usd) : '';
        const thresholds = assistant.alert_thresholds || [];
        quotaEditAlertThresholdsStr = thresholds.length > 0 ? thresholds.join(', ') : '';
        quotaSaveError = null;
        quotaSaveSuccess = null;
    }

    function closeQuotaEditModal() {
        quotaEditAssistant = null;
        quotaSaveError = null;
        quotaSaveSuccess = null;
    }

    async function saveQuota() {
        if (!quotaEditAssistant) return;
        isSavingQuota = true;
        quotaSaveError = null;
        quotaSaveSuccess = null;
        try {
            const token = getAuthToken();
            if (!token) throw new Error('Authentication token not found.');
            const limitVal = String(quotaEditLimitStr ?? '').trim();
            /** @type {number | null} */
            const cost_limit_usd = limitVal === '' ? null : parseFloat(limitVal);
            if (limitVal !== '' && (cost_limit_usd === null || isNaN(cost_limit_usd) || cost_limit_usd < 0)) {
                quotaSaveError = 'Cost limit must be a positive number (or leave blank for unlimited).';
                return;
            }

            // Parse alert thresholds
            let alert_thresholds = [];
            const thresholdsVal = String(quotaEditAlertThresholdsStr ?? '').trim();
            if (thresholdsVal !== '') {
                const parts = thresholdsVal.split(',').map(s => parseFloat(s.trim()));
                if (parts.some(isNaN) || parts.some(p => p <= 0)) {
                    quotaSaveError = 'Alert thresholds must be a comma-separated list of positive numbers (e.g. 50, 80).';
                    return;
                }
                alert_thresholds = parts;
            }

            const response = await axios.put(
                getApiUrl(`/admin/assistant/${quotaEditAssistant.id}/quota`),
                { enabled: quotaEditEnabled, cost_limit_usd, alert_thresholds },
                { headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' } }
            );
            // Patch the row in costData
            const updated = response.data;
            costData = costData.map(a => a.id === quotaEditAssistant.id
                ? {
                    ...a,
                    quota_enabled: updated.quota.enabled,
                    cost_limit_usd: updated.quota.cost_limit_usd,
                    alert_thresholds: updated.quota.alert_thresholds || [],
                    quota_exceeded: updated.quota_exceeded,
                }
                : a
            );
            quotaSaveSuccess = 'Quota saved successfully.';
            setTimeout(() => { closeQuotaEditModal(); }, 1200);
        } catch (err) {
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                quotaSaveError = err.response.data.detail;
            } else if (err instanceof Error) {
                quotaSaveError = err.message;
            } else {
                quotaSaveError = 'Failed to save quota.';
            }
        } finally {
            isSavingQuota = false;
        }
    }



    /** @param {string} text @param {string} label */
    async function copyToClipboard(text, label) {
        try {
            await navigator.clipboard.writeText(text);
            ltiCopied = label;
            setTimeout(() => { ltiCopied = ''; }, 2000);
        } catch {
            // Fallback
            const textarea = document.createElement('textarea');
            textarea.value = text;
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
            ltiCopied = label;
            setTimeout(() => { ltiCopied = ''; }, 2000);
        }
    }

    async function fetchLtiGlobalConfig() {
        isLoadingLtiGlobal = true;
        ltiGlobalError = null;
        try {
            const token = localStorage.getItem('userToken');
            if (!token) throw new Error('Not authenticated');
            const response = await axios.get(getApiUrl('/admin/lti-global-config'), {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            ltiGlobalConfig = response.data;
            ltiGlobalForm = {
                consumer_key: response.data.oauth_consumer_key || '',
                consumer_secret: ''
            };
        } catch (err) {
            ltiGlobalError = err?.response?.data?.detail || err.message || 'Failed to load LTI config';
        } finally {
            isLoadingLtiGlobal = false;
        }
    }

    async function saveLtiGlobalConfig() {
        ltiGlobalError = null;
        ltiGlobalSuccess = null;
        try {
            const token = localStorage.getItem('userToken');
            if (!token) throw new Error('Not authenticated');
            if (!ltiGlobalForm.consumer_key) {
                ltiGlobalError = 'Consumer key is required';
                return;
            }
            if (!ltiHasSecret && !ltiGlobalForm.consumer_secret) {
                ltiGlobalError = 'Consumer secret is required for first-time setup';
                return;
            }
            const payload = { oauth_consumer_key: ltiGlobalForm.consumer_key };
            if (ltiGlobalForm.consumer_secret) {
                payload.oauth_consumer_secret = ltiGlobalForm.consumer_secret;
            }
            await axios.put(getApiUrl('/admin/lti-global-config'), payload, {
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
            });
            ltiGlobalSuccess = 'Global LTI configuration saved successfully.';
            ltiGlobalForm.consumer_secret = '';
            await fetchLtiGlobalConfig();
            setTimeout(() => { ltiGlobalSuccess = null; }, 4000);
        } catch (err) {
            ltiGlobalError = err?.response?.data?.detail || err.message || 'Failed to save LTI config';
        }
    }

    // --- URL Handling ---
    /** @type {Function|null} */
    let unsubscribePage = null;
    /** @type {Function|null} */
    let unsubscribeUser = null;

    // --- Navigation Functions ---
    function showDashboard() {
        currentView = 'dashboard';
        goto(`${base}/admin`, { replaceState: true });
        // Fetch system stats when dashboard is shown
        fetchSystemStats();
    }

    function showUsers() {
        currentView = 'users';
        goto(`${base}/admin?view=users`, { replaceState: true });
        // Always fetch users when this view is explicitly selected
        fetchUsers();
    }

    function showLtiSettings() {
        currentView = 'lti-settings';
        goto(`${base}/admin?view=lti-settings`, { replaceState: true });
        fetchLtiGlobalConfig();
    }

    function showCostManagement() {
        currentView = 'cost-management';
        goto(`${base}/admin?view=cost-management`, { replaceState: true });
        fetchCostData();
    }

    async function fetchCostData() {
        if (isLoadingCostData) return;
        isLoadingCostData = true;
        costDataError = null;
        try {
            const token = getAuthToken();
            if (!token) throw new Error('Authentication token not found.');
            const response = await axios.get(getApiUrl('/admin/cost-overview'), {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            costData = response.data?.assistants || [];
        } catch (err) {
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                costDataError = err.response.data.detail;
            } else if (err instanceof Error) {
                costDataError = err.message;
            } else {
                costDataError = 'Failed to load cost data.';
            }
            costData = [];
        } finally {
            isLoadingCostData = false;
        }
    }


    function showOrganizations() {
        currentView = 'organizations';
        goto(`${base}/admin?view=organizations`, { replaceState: true });
        // Always fetch organizations when this view is explicitly selected
        fetchOrganizations();
    }

    /**
     * Navigate to user detail view for a specific user
     * @param {number} userId
     */
    function showUserDetail(userId) {
        currentView = 'user-detail';
        userDetailId = userId;
        goto(`${base}/admin?view=user-detail&id=${userId}`, { replaceState: true });
        fetchUserDetail(userId);
    }

    /**
     * Fetch user profile/detail for the admin user-detail view
     * @param {number} userId
     */
    async function fetchUserDetail(userId) {
        isLoadingUserDetail = true;
        userDetailError = null;
        userDetailProfile = null;
        try {
            const token = $user?.token;
            if (!token) throw new Error('Not authenticated');
            const profile = await adminService.getUserProfile(token, userId);
            userDetailProfile = profile;
        } catch (err) {
            userDetailError = err instanceof Error ? err.message : String(err);
        } finally {
            isLoadingUserDetail = false;
        }
    }

    // --- Modal Functions ---
    function openCreateUserModal() {
        // Reset form state
        newUser = {
            email: '',
            name: '',
            password: '',
            role: 'user',
            organization_id: null,
            user_type: 'creator'
        };
        createUserError = null;
        createUserSuccess = false;
        isCreateUserModalOpen = true;
        
        // Fetch organizations for the dropdown
        fetchOrganizationsForUsers();
    }

    function closeCreateUserModal() {
        isCreateUserModalOpen = false;
        // Clear any previous state
        createUserError = null;
    }

    /**
     * Open the change password modal for a specific user
     * @param {string} email - User's email
     * @param {string} name - User's name for display
     */
    function openChangePasswordModal(email, name) {
        // Reset form state
        passwordChangeData = {
            email: email,
            new_password: ''
        };
        selectedUserName = name;
        changePasswordError = null;
        changePasswordSuccess = false;
        isChangePasswordModalOpen = true;
    }

    function closeChangePasswordModal() {
        isChangePasswordModalOpen = false;
        // Clear any previous state
        changePasswordError = null;
        selectedUserName = '';
    }

    // User enable/disable functions for system admin  
    // --- Bulk Selection Functions ---
    function handleSelectAll() {
        const selectAllCheckbox = /** @type {HTMLInputElement|null} */ (document.querySelector('input[aria-label="Select all users"]'));
        if (selectAllCheckbox?.checked) {
            // Select all users except current user
            users.forEach(u => {
                if (!(currentUserData && currentUserData.email === u.email)) {
                    u.selected = true;
                }
            });
        } else {
            users.forEach(u => u.selected = false);
        }
    }

    function clearSelection() {
        users.forEach(u => u.selected = false);
    }

    // --- Enable/Disable Dialog Functions ---
    /**
     * @param {any} user
     */
    function showDisableDialog(user) {
        targetUser = user;
        actionType = 'single';
        showDisableConfirm = true;
    }

    /**
     * @param {any} user
     */
    function showEnableDialog(user) {
        targetUser = user;
        actionType = 'single';
        showEnableConfirm = true;
    }

    function handleBulkDisable() {
        if (selectedUsers.length === 0) return;
        actionType = 'bulk';
        showDisableConfirm = true;
    }

    function handleBulkEnable() {
        if (selectedUsers.length === 0) return;
        actionType = 'bulk';
        showEnableConfirm = true;
    }

    async function confirmDisable() {
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found');
            }

            if (actionType === 'single') {
                await adminService.disableUser(token, targetUser.id);
                console.log(`User ${targetUser.email} disabled`);
                showNotification('success', 'User Disabled', `User ${targetUser.name} has been disabled successfully.`);
            } else {
                const result = await adminService.disableUsersBulk(token, selectedUsers);
                console.log(`Disabled ${result.disabled} user(s)`);
                showNotification('success', 'Users Disabled', `Successfully disabled ${result.disabled} user(s)${result.failed > 0 ? `. Failed: ${result.failed}` : ''}`);
            }
            
            clearSelection();
            await fetchUsers(); // Refresh list
        } catch (error) {
            console.error('Failed to disable user(s):', error);
            showNotification('error', 'Error', error.message || 'Failed to disable user(s)');
        } finally {
            showDisableConfirm = false;
            targetUser = null;
        }
    }

    async function confirmEnable() {
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found');
            }

            if (actionType === 'single') {
                await adminService.enableUser(token, targetUser.id);
                console.log(`User ${targetUser.email} enabled`);
                showNotification('success', 'User Enabled', `User ${targetUser.name} has been enabled successfully.`);
            } else {
                const result = await adminService.enableUsersBulk(token, selectedUsers);
                console.log(`Enabled ${result.enabled} user(s)`);
                showNotification('success', 'Users Enabled', `Successfully enabled ${result.enabled} user(s)${result.failed > 0 ? `. Failed: ${result.failed}` : ''}`);
            }
            
            clearSelection();
            await fetchUsers(); // Refresh list
        } catch (error) {
            console.error('Failed to enable user(s):', error);
            showNotification('error', 'Error', error.message || 'Failed to enable user(s)');
        } finally {
            showEnableConfirm = false;
            targetUser = null;
        }
    }

    /**
     * @param {any} user
     */
    async function toggleUserStatusAdmin(user) {
        // Use the new modal-based approach
        if (user.enabled) {
            showDisableDialog(user);
        } else {
            showEnableDialog(user);
        }
    }

    // --- Delete User Dialog Functions ---
    let showDeleteConfirm = $state(false);
    let deleteTargetUser = $state(/** @type {any | null} */ (null));
    let userDependencies = $state(/** @type {any | null} */ (null));
    let isCheckingDependencies = $state(false);

    /**
     * @param {any} user
     */
    async function showDeleteDialog(user) {
        deleteTargetUser = user;
        isCheckingDependencies = true;
        showDeleteConfirm = true;
        
        // Check if user has dependencies
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found');
            }
            
            userDependencies = await adminService.checkUserDependencies(token, user.id);
        } catch (error) {
            console.error('Error checking user dependencies:', error);
            userDependencies = null;
        } finally {
            isCheckingDependencies = false;
        }
    }

    async function confirmDelete() {
        if (!deleteTargetUser) return;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found');
            }

            await adminService.deleteUser(token, deleteTargetUser.id);
            console.log(`User ${deleteTargetUser.email} deleted`);
            showNotification('success', 'User Deleted', `User ${deleteTargetUser.name} has been deleted successfully.`);
            
            await fetchUsers(); // Refresh list
        } catch (err) {
            const error = err instanceof Error ? err : new Error('Unknown error');
            console.error('Failed to delete user:', error);
            showNotification('error', 'Error', error.message || 'Failed to delete user');
        } finally {
            showDeleteConfirm = false;
            deleteTargetUser = null;
            userDependencies = null;
        }
    }

    function closeDeleteDialog() {
        showDeleteConfirm = false;
        deleteTargetUser = null;
        userDependencies = null;
    }

    function openCreateOrgModal() {
        // Form state is now managed by OrgForm component
        isCreateOrgModalOpen = true;
    }

    function closeCreateOrgModal() {
        isCreateOrgModalOpen = false;
    }

    /**
     * Open the view configuration modal for a specific organization
     * @param {any} org - Organization object
     */
    function openViewConfigModal(org) {
        selectedOrg = org;
        selectedOrgConfig = null;
        configError = null;
        isViewConfigModalOpen = true;
        fetchOrganizationConfig(org.slug);
    }

    function closeViewConfigModal() {
        isViewConfigModalOpen = false;
        selectedOrg = null;
        selectedOrgConfig = null;
        configError = null;
    }

    /**
     * Navigate to organization admin interface for a specific organization
     * @param {any} org - Organization object
     */
    function administerOrganization(org) {
        // Navigate to org-admin with organization parameter
        goto(`${base}/org/${encodeURIComponent(org.slug)}/dashboard`);
    }

    // --- Organization Members Management ---

    /**
     * Open the members modal for an organization
     * @param {any} org - Organization object
     */
    function openMembersModal(org) {
        membersModalOrg = org;
        orgMembers = [];
        membersError = null;
        roleUpdateSuccess = null;
        isMembersModalOpen = true;
        fetchOrgMembers(org.slug);
    }

    /**
     * Close the members modal
     */
    function closeMembersModal() {
        isMembersModalOpen = false;
        membersModalOrg = null;
        orgMembers = [];
        membersError = null;
        roleUpdateSuccess = null;
    }

    /**
     * Fetch members for an organization
     * @param {string} orgSlug - Organization slug
     */
    async function fetchOrgMembers(orgSlug) {
        isLoadingMembers = true;
        membersError = null;
        try {
            const token = getAuthToken();
            if (!token) throw new Error('Authentication required');
            
            const response = await axios.get(getApiUrl(`/admin/org-admin/users?org=${orgSlug}`), {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (response.data && Array.isArray(response.data)) {
                orgMembers = response.data;
            } else {
                throw new Error('Invalid response');
            }
        } catch (err) {
            console.error('Error fetching org members:', err);
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                membersError = err.response.data.detail;
            } else if (err instanceof Error) {
                membersError = err.message;
            } else {
                membersError = 'Failed to load organization members.';
            }
        } finally {
            isLoadingMembers = false;
        }
    }

    /**
     * Update a member's role in an organization
     * @param {number} userId - User ID
     * @param {string} newRole - New role ('admin' or 'member')
     */
    async function updateMemberRole(userId, newRole) {
        if (!membersModalOrg) return;
        
        isUpdatingRole = true;
        roleUpdateSuccess = null;
        membersError = null;
        
        try {
            const token = getAuthToken();
            if (!token) throw new Error('Authentication required');
            
            const response = await axios.put(
                getApiUrl(`/admin/organizations/${membersModalOrg.slug}/members/${userId}/role`),
                { role: newRole },
                { headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' } }
            );
            
            if (response.data?.success) {
                roleUpdateSuccess = response.data.message;
                // Refresh the members list
                await fetchOrgMembers(membersModalOrg.slug);
                // Clear success message after 3 seconds
                setTimeout(() => { roleUpdateSuccess = null; }, 3000);
            }
        } catch (err) {
            console.error('Error updating member role:', err);
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                membersError = err.response.data.detail;
            } else if (err instanceof Error) {
                membersError = err.message;
            } else {
                membersError = 'Failed to update user role.';
            }
        } finally {
            isUpdatingRole = false;
        }
    }

    // --- Form Handling ---
    /**
     * @param {SubmitEvent} e - The form submission event
     */
    async function handleCreateUser(e) {
        e.preventDefault();
        
        // Read values directly from DOM via FormData (more reliable with automated testing)
        const form = /** @type {HTMLFormElement} */ (e.target);
        const formDataObj = new FormData(form);
        const email = /** @type {string} */ (formDataObj.get('email') || '').toString().trim();
        const name = /** @type {string} */ (formDataObj.get('name') || '').toString().trim();
        const password = /** @type {string} */ (formDataObj.get('password') || '').toString();
        const role = /** @type {string} */ (formDataObj.get('role') || 'user').toString();
        const userTypeFromForm = /** @type {string} */ (formDataObj.get('user_type') || 'creator').toString();
        const organizationId = formDataObj.get('organization_id');
        
        // Basic form validation
        if (!email || !name || !password) {
            createUserError = localeLoaded ? $_('admin.users.errors.fillRequired', { default: 'Please fill in all required fields.' }) : 'Please fill in all required fields.';
            return;
        }
        
        if (!email.includes('@')) {
            createUserError = localeLoaded ? $_('admin.users.errors.invalidEmail', { default: 'Please enter a valid email address.' }) : 'Please enter a valid email address.';
            return;
        }
        
        createUserError = null;
        isCreatingUser = true;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error(localeLoaded ? $_('admin.users.errors.authTokenNotFound', { default: 'Authentication token not found. Please log in again.' }) : 'Authentication token not found. Please log in again.');
            }
            
            // Construct form data in URL-encoded format
            const formData = new URLSearchParams();
            formData.append('email', email);
            formData.append('name', name);
            formData.append('password', password);
            formData.append('role', role);
            // Ensure admin users have user_type='creator'
            const userType = role === 'admin' ? 'creator' : userTypeFromForm;
            formData.append('user_type', userType);
            
            // Add organization_id if selected
            if (organizationId && organizationId !== 'null' && organizationId !== '') {
                formData.append('organization_id', String(organizationId));
            }
            
            const apiUrl = getApiUrl('/admin/users/create');
            console.log(`Creating user at: ${apiUrl}`);
            
            const response = await axios.post(apiUrl, formData, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/x-www-form-urlencoded'
                }
            });
            
            console.log('Create user response:', response.data);
            
            if (response.data && response.data.success) {
                createUserSuccess = true;
                // Wait 1.5 seconds to show success message, then close modal and refresh list
                setTimeout(() => {
                    closeCreateUserModal();
                    fetchUsers(); // Refresh the users list
                }, 1500);
            } else {
                throw new Error(response.data.error || (localeLoaded ? $_('admin.users.errors.createFailed', { default: 'Failed to create user.' }) : 'Failed to create user.'));
            }
        } catch (err) {
            console.error('Error creating user:', err);
            if (axios.isAxiosError(err) && err.response?.data?.error) {
                createUserError = err.response.data.error;
            } else if (axios.isAxiosError(err) && err.response?.data?.detail) {
                // Handle validation errors from FastAPI
                if (Array.isArray(err.response.data.detail)) {
                    /** @type {Array<{msg: string}>} */
                    const details = err.response.data.detail;
                    createUserError = details.map(d => d.msg).join(', ');
                } else {
                    createUserError = err.response.data.detail;
                }
            } else if (err instanceof Error) {
                createUserError = err.message;
            } else {
                createUserError = localeLoaded ? $_('admin.users.errors.unknownError', { default: 'An unknown error occurred while creating the user.' }) : 'An unknown error occurred while creating the user.';
            }
        } finally {
            isCreatingUser = false;
        }
    }

    /**
     * Handle password change form submission
     * @param {Event} e - The form submission event
     */
    async function handleChangePassword(e) {
        e.preventDefault();
        
        // Basic form validation
        if (!passwordChangeData.new_password) {
            changePasswordError = localeLoaded ? $_('admin.users.errors.passwordRequired', { default: 'Please enter a new password.' }) : 'Please enter a new password.';
            return;
        }
        
        if (passwordChangeData.new_password.length < 8) {
            changePasswordError = localeLoaded ? $_('admin.users.errors.passwordMinLength', { default: 'Password should be at least 8 characters.' }) : 'Password should be at least 8 characters.';
            return;
        }
        
        changePasswordError = null;
        isChangingPassword = true;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error(localeLoaded ? $_('admin.users.errors.authTokenNotFound', { default: 'Authentication token not found. Please log in again.' }) : 'Authentication token not found. Please log in again.');
            }
            
            // Construct form data in URL-encoded format
            const formData = new URLSearchParams();
            formData.append('email', passwordChangeData.email);
            formData.append('new_password', passwordChangeData.new_password);
            
            const apiUrl = getApiUrl('/admin/users/update-password');
            console.log(`Changing password at: ${apiUrl}`);
            
            const response = await axios.post(apiUrl, formData, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/x-www-form-urlencoded'
                }
            });
            
            console.log('Change password response:', response.data);
            
            if (response.data && response.data.success) {
                changePasswordSuccess = true;
                // Wait 1.5 seconds to show success message, then close modal
                setTimeout(() => {
                    closeChangePasswordModal();
                }, 1500);
            } else {
                throw new Error(response.data.error || response.data.message || (localeLoaded ? $_('admin.users.errors.passwordChangeFailed', { default: 'Failed to change password.' }) : 'Failed to change password.'));
            }
        } catch (err) {
            console.error('Error changing password:', err);
            if (axios.isAxiosError(err) && err.response?.data?.error) {
                changePasswordError = err.response.data.error;
            } else if (axios.isAxiosError(err) && err.response?.data?.detail) {
                // Handle validation errors from FastAPI
                if (Array.isArray(err.response.data.detail)) {
                    /** @type {Array<{msg: string}>} */
                    const details = err.response.data.detail;
                    changePasswordError = details.map(d => d.msg).join(', ');
                } else {
                    changePasswordError = err.response.data.detail;
                }
            } else if (err instanceof Error) {
                changePasswordError = err.message;
            } else {
                changePasswordError = localeLoaded ? $_('admin.users.errors.passwordChangeUnknownError', { default: 'An unknown error occurred while changing the password.' }) : 'An unknown error occurred while changing the password.';
            }
        } finally {
            isChangingPassword = false;
        }
    }

    // --- Keyboard Event Handlers ---
    function handleKeydown(event) {
        // Handle ESC key to close modals
        if (event.key === 'Escape') {
            if (quotaEditAssistant) {
                closeQuotaEditModal();
            } else if (isCreateOrgModalOpen) {
                closeCreateOrgModal();
            } else if (isViewConfigModalOpen) {
                closeViewConfigModal();
            } else if (isChangePasswordModalOpen) {
                closeChangePasswordModal();
            }
        }
    }

    // --- Lifecycle ---
    onMount(() => {
        console.log("Admin page mounted");
        
        // Add global keydown listener for ESC key
        document.addEventListener('keydown', handleKeydown);
        
        // Check if user is logged in and is admin
        unsubscribeUser = user.subscribe(userData => {
            currentUserData = userData; // Store current user data for self-disable prevention
            
            if (userData.isLoggedIn) {
                // Gate the admin UI on the admin role (#416). The backend
                // authorizes the data, but the page must not render for
                // non-admins (client-side defense in depth).
                const userRole = userData.data?.role;
                if (userRole !== 'admin') {
                    console.warn("User lacks admin role, redirecting:", userRole);
                    goto(`${base}/`);
                }
            } else {
                console.warn("User not logged in, redirecting to login");
                goto(`${base}/`);
            }
        });

        unsubscribePage = page.subscribe(currentPage => {
            const viewParam = currentPage.url.searchParams.get('view');
            
            if (viewParam === 'users') {
                console.log("URL indicates 'users' view.");
                currentView = 'users';
                fetchUsers(); // Always fetch when the view is users
                fetchOrganizationsForUsers(); // Fetch organizations for filter dropdown
            } else if (viewParam === 'organizations') {
                console.log("URL indicates 'organizations' view.");
                currentView = 'organizations';
                fetchOrganizations(); // Always fetch when the view is organizations
            } else if (viewParam === 'lti-settings') {
                console.log("URL indicates 'lti-settings' view.");
                currentView = 'lti-settings';
                fetchLtiGlobalConfig();
            } else if (viewParam === 'cost-management') {
                console.log("URL indicates 'cost-management' view.");
                currentView = 'cost-management';
                fetchCostData();
            } else if (viewParam === 'user-detail') {
                const idParam = currentPage.url.searchParams.get('id');
                if (idParam) {
                    console.log("URL indicates 'user-detail' view for user:", idParam);
                    const userId = parseInt(idParam, 10);
                    if (!isNaN(userId)) {
                        currentView = 'user-detail';
                        userDetailId = userId;
                        fetchUserDetail(userId);
                    } else {
                        currentView = 'users';
                        fetchUsers();
                    }
                } else {
                    currentView = 'users';
                    fetchUsers();
                }
            } else {
                console.log("URL indicates 'dashboard' view.");
                currentView = 'dashboard';
                fetchSystemStats(); // Fetch system stats for dashboard
            }
        });

        // Initial fetch if needed based on the current view
        if (currentView === 'users') {
            fetchUsers();
            fetchOrganizationsForUsers(); // Fetch organizations for filter dropdown
        } else if (currentView === 'organizations') {
            fetchOrganizations();
        } else if (currentView === 'dashboard') {
            fetchSystemStats();
        }
    });

    onDestroy(() => {
        console.log("Admin page unmounting");
        
        // Remove global keydown listener (only on client)
        if (browser) {
            document.removeEventListener('keydown', handleKeydown);
        }
        
        if (unsubscribePage) {
            unsubscribePage();
        }
        if (unsubscribeUser) {
            unsubscribeUser();
        }
    });

    // --- Data Fetching ---
    // Get auth token from user store
    function getAuthToken() {
        const userData = $user;
        if (!userData.isLoggedIn || !userData.token) {
            console.error("No authentication token available. User must be logged in.");
            return null;
        }
        return userData.token;
    }

    // Fetch system-wide statistics for dashboard
    async function fetchSystemStats() {
        if (isLoadingStats) {
            console.log("Already loading stats, skipping duplicate request");
            return;
        }
        
        console.log("Fetching system statistics...");
        isLoadingStats = true;
        statsError = null;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = getApiUrl('/admin/system-stats');
            console.log(`Fetching stats from: ${apiUrl}`);

            const response = await axios.get(apiUrl, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            console.log('System Stats Response:', response.data);
            systemStats = response.data;
        } catch (err) {
            console.error('Error fetching system stats:', err);
            if (axios.isAxiosError(err) && err.response?.status === 401) {
                statsError = 'Access denied. Admin privileges required.';
            } else if (axios.isAxiosError(err) && err.response?.status === 403) {
                statsError = 'Admin privileges required to view system statistics.';
            } else if (axios.isAxiosError(err) && err.response?.data?.detail) {
                statsError = err.response.data.detail;
            } else if (err instanceof Error) {
                statsError = err.message;
            } else {
                statsError = 'An unknown error occurred while fetching statistics.';
            }
            systemStats = null;
        } finally {
            isLoadingStats = false;
        }
    }

    async function fetchUsers() {
        if (isLoadingUsers) {
            console.log("Already loading users, skipping duplicate request");
            return;
        }
        
        console.log("Fetching all users...");
        isLoadingUsers = true;
        usersError = null;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = getApiUrl('/users');
            console.log(`Fetching users from: ${apiUrl}`);

            const response = await axios.get(apiUrl, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            console.log('API Response:', response.data);

            if (response.data && response.data.success) {
                allUsers = (response.data.data || []).map(u => ({...u, selected: false}));
                console.log(`Fetched ${allUsers.length} users`);
                applyUsersFilters();
            } else {
                throw new Error(response.data.error || 'Failed to fetch users.');
            }
        } catch (err) {
            console.error('Error fetching users:', err);
            if (axios.isAxiosError(err) && err.response?.status === 401) {
                usersError = 'Access denied. Admin privileges required.';
            } else if (axios.isAxiosError(err) && err.response?.data?.error) {
                usersError = err.response.data.error;
            } else if (err instanceof Error) {
                usersError = err.message;
            } else {
                usersError = 'An unknown error occurred while fetching users.';
            }
            allUsers = [];
            displayUsers = [];
        } finally {
            isLoadingUsers = false;
        }
    }
    
    // Apply filters, sorting, and pagination to users
    function applyUsersFilters() {
        // Build filters object with custom logic for merged user_type filter
        /** @type {Record<string, any>} */
        const filters = {
            enabled: usersFilterEnabled === '' ? null : usersFilterEnabled,
            'organization.name': usersFilterOrg ? (organizationsForUsers.find(o => String(o.id) === usersFilterOrg)?.name || null) : null
        };
        
        // Handle merged user_type filter (can be 'admin', 'creator', 'lti_creator', or 'end_user')
        if (usersFilterType === 'admin') {
            // Admin users: filter by role === 'admin'
            filters.role = 'admin';
        } else if (usersFilterType === 'end_user') {
            // End users: filter by user_type === 'end_user'
            filters.user_type = 'end_user';
        } else if (usersFilterType === 'lti_creator') {
            // LTI Creator users: filter by auth_provider === 'lti_creator'
            filters.auth_provider = 'lti_creator';
        }
        
        /** @type {any} */
        let result = processListData(allUsers, {
            search: usersSearch,
            searchFields: ['name', 'email', 'organization.name'],
            filters: filters,
            sortBy: usersSortBy,
            sortOrder: usersSortOrder,
            page: usersPage,
            itemsPerPage: usersPerPage
        });
        
        // Additional filtering for 'creator' type (non-admin, non-LTI creators)
        if (usersFilterType === 'creator') {
            result.items = result.items.filter((/** @type {any} */ u) => u.role !== 'admin' && u.user_type === 'creator' && u.auth_provider !== 'lti_creator');
            result.filteredCount = result.items.length;
            result.totalPages = Math.ceil(result.filteredCount / usersPerPage) || 1;
            const safePage = Math.max(1, Math.min(usersPage, result.totalPages));
            result.currentPage = safePage;
            result.items = result.items.slice((safePage - 1) * usersPerPage, safePage * usersPerPage);
        }
        
        displayUsers = result.items.map((/** @type {any} */ u) => ({...u, selected: u.selected || false}));
        usersTotalItems = result.filteredCount;
        usersTotalPages = result.totalPages;
        usersPage = result.currentPage;
    }
    
    // Users filter/sort/pagination event handlers
    function handleUsersSearchChange(event) {
        usersSearch = event.detail.value;
        usersPage = 1;
        applyUsersFilters();
    }
    
    function handleUsersFilterChange(event) {
        const { key, value } = event.detail;
        if (key === 'user_type') usersFilterType = value;
        else if (key === 'enabled') usersFilterEnabled = value;
        else if (key === 'organization') usersFilterOrg = value;
        usersPage = 1;
        applyUsersFilters();
    }
    
    function handleUsersSortChange(event) {
        usersSortBy = event.detail.sortBy;
        usersSortOrder = event.detail.sortOrder;
        applyUsersFilters();
    }
    
    /** @param {string} column */
    function handleColumnSort(column) {
        if (usersSortBy === column) {
            // Toggle order if clicking same column
            usersSortOrder = usersSortOrder === 'asc' ? 'desc' : 'asc';
        } else {
            // New column, default to ascending
            usersSortBy = column;
            usersSortOrder = 'asc';
        }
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
    
    function handleUsersClearFilters() {
        usersSearch = '';
        usersFilterType = '';
        usersFilterEnabled = '';
        usersFilterOrg = '';
        usersSortBy = 'id';
        usersSortOrder = 'asc';
        usersPage = 1;
        applyUsersFilters();
    }

    async function fetchOrganizations() {
        if (isLoadingOrganizations) {
            console.log("Already loading organizations, skipping duplicate request");
            return;
        }
        
        console.log("Fetching organizations...");
        isLoadingOrganizations = true;
        organizationsError = null;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = getApiUrl('/admin/organizations');
            console.log(`Fetching organizations from: ${apiUrl}`);

            const response = await axios.get(apiUrl, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            console.log('Organizations API Response:', response.data);

            if (response.data && Array.isArray(response.data)) {
                organizations = response.data;
                console.log(`Fetched ${organizations.length} organizations`);
            } else {
                throw new Error('Invalid response format.');
            }
        } catch (err) {
            console.error('Error fetching organizations:', err);
            if (axios.isAxiosError(err) && err.response?.status === 401) {
                organizationsError = 'Access denied. Admin privileges required.';
            } else if (axios.isAxiosError(err) && err.response?.data?.detail) {
                organizationsError = err.response.data.detail;
            } else if (err instanceof Error) {
                organizationsError = err.message;
            } else {
                organizationsError = 'An unknown error occurred while fetching organizations.';
            }
            organizations = [];
        } finally {
            isLoadingOrganizations = false;
        }
    }

    async function fetchOrganizationsForUsers() {
        if (isLoadingOrganizationsForUsers) {
            console.log("Already loading organizations for users, skipping duplicate request");
            return;
        }
        
        console.log("Fetching organizations for user creation...");
        isLoadingOrganizationsForUsers = true;
        organizationsForUsersError = null;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = getApiUrl('/admin/organizations/list');
            console.log(`Fetching organizations for users from: ${apiUrl}`);

            const response = await axios.get(apiUrl, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            console.log('Organizations for Users API Response:', response.data);

            if (response.data && response.data.success && Array.isArray(response.data.data)) {
                organizationsForUsers = response.data.data;
                console.log(`Fetched ${organizationsForUsers.length} organizations for user assignment`);
            } else {
                throw new Error('Invalid response format.');
            }
        } catch (err) {
            console.error('Error fetching organizations for users:', err);
            if (axios.isAxiosError(err) && err.response?.status === 401) {
                organizationsForUsersError = 'Access denied. Admin privileges required.';
            } else if (axios.isAxiosError(err) && err.response?.data?.detail) {
                organizationsForUsersError = err.response.data.detail;
            } else if (err instanceof Error) {
                organizationsForUsersError = err.message;
            } else {
                organizationsForUsersError = 'An unknown error occurred while fetching organizations.';
            }
            organizationsForUsers = [];
        } finally {
            isLoadingOrganizationsForUsers = false;
        }
    }

    /**
     * @param {string} slug - Organization slug
     */
    async function fetchOrganizationConfig(slug) {
        if (!slug) return;
        
        isLoadingOrgConfig = true;
        configError = null;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = getApiUrl(`/admin/organizations/${slug}/config`);
            console.log(`Fetching organization config from: ${apiUrl}`);

            const response = await axios.get(apiUrl, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            console.log('Organization config response:', response.data);
            selectedOrgConfig = response.data;
        } catch (err) {
            console.error('Error fetching organization config:', err);
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                configError = err.response.data.detail;
            } else if (err instanceof Error) {
                configError = err.message;
            } else {
                configError = 'An unknown error occurred while fetching configuration.';
            }
        } finally {
            isLoadingOrgConfig = false;
        }
    }

    async function syncSystemOrganization() {
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = getApiUrl('/admin/organizations/system/sync');
            console.log(`Syncing system organization at: ${apiUrl}`);

            const response = await axios.post(apiUrl, {}, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            console.log('Sync system organization response:', response.data);
            
            // Refresh organizations list
            fetchOrganizations();
            
            // Show success message
            showNotification('success', 'Sync Complete', 'System organization synced successfully!');
        } catch (err) {
            console.error('Error syncing system organization:', err);
            let errorMessage = 'Failed to sync system organization.';
            
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                errorMessage = err.response.data.detail;
            } else if (err instanceof Error) {
                errorMessage = err.message;
            }
            
            showNotification('error', 'Error', errorMessage);
        }
    }

    /**
     * Open delete organization confirmation modal
     * @param {string} slug - Organization slug
     */
    function deleteOrganization(slug) {
        orgToDelete = slug;
        showDeleteOrgModal = true;
    }
    
    /**
     * Confirm organization deletion
     */
    async function confirmDeleteOrganization() {
        if (!orgToDelete || isDeletingOrg) return;
        isDeletingOrg = true;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = getApiUrl(`/admin/organizations/${orgToDelete}`);
            console.log(`Deleting organization at: ${apiUrl}`);

            const response = await axios.delete(apiUrl, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            console.log('Delete organization response:', response.data);
            
            // Refresh organizations list
            fetchOrganizations();
            
            // Close modal and reset state
            showDeleteOrgModal = false;
            orgToDelete = null;
            
            // Show success message
            showNotification('success', 'Organization Deleted', 'Organization deleted successfully!');
        } catch (err) {
            console.error('Error deleting organization:', err);
            let errorMessage = 'Failed to delete organization.';
            
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                errorMessage = err.response.data.detail;
            } else if (err instanceof Error) {
                errorMessage = err.message;
            }
            
            showNotification('error', 'Error', errorMessage);
        } finally {
            isDeletingOrg = false;
        }
    }
    
    /**
     * Cancel organization deletion
     */
    function cancelDeleteOrganization() {
        if (isDeletingOrg) return;
        showDeleteOrgModal = false;
        orgToDelete = null;
    }

    // --- Migration Modal State ---
    let isMigrationModalOpen = $state(false);
    let migrationSourceOrg = $state(null);
    let migrationTargetOrgSlug = $state('');
    let migrationValidationResult = $state(null);
    let isValidatingMigration = $state(false);
    let migrationValidationError = $state(null);
    let isMigrating = $state(false);
    let migrationPreserveAdminRoles = $state(false);
    let migrationDeleteSource = $state(false);
    let migrationConflictStrategy = $state('rename');
    let migrationError = $state(null);
    let migrationSuccess = $state(false);
    let migrationReport = $state(null);

    /**
     * Open migration modal and validate migration
     * @param {any} org - Source organization
     */
    async function openMigrationModal(org) {
        migrationSourceOrg = org;
        migrationTargetOrgSlug = '';
        migrationValidationResult = null;
        migrationValidationError = null;
        migrationPreserveAdminRoles = false;
        migrationDeleteSource = false;
        migrationConflictStrategy = 'rename';
        migrationError = null;
        migrationSuccess = false;
        migrationReport = null;
        isMigrationModalOpen = true;
    }

    function closeMigrationModal() {
        isMigrationModalOpen = false;
        migrationSourceOrg = null;
        migrationTargetOrgSlug = '';
        migrationValidationResult = null;
        migrationValidationError = null;
        migrationError = null;
        migrationSuccess = false;
        migrationReport = null;
    }

    /**
     * Validate migration before execution
     */
    async function validateMigration() {
        if (!migrationTargetOrgSlug || !migrationSourceOrg) {
            migrationValidationError = 'Please select a target organization';
            return;
        }

        isValidatingMigration = true;
        migrationValidationError = null;

        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = getApiUrl(`/admin/organizations/${migrationSourceOrg.slug}/migration/validate`);
            const response = await axios.post(apiUrl, {
                target_organization_slug: migrationTargetOrgSlug
            }, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            migrationValidationResult = response.data;
            
            if (!migrationValidationResult.can_migrate) {
                migrationValidationError = migrationValidationResult.error || 'Migration validation failed';
            }
        } catch (err) {
            console.error('Error validating migration:', err);
            migrationValidationError = 'Failed to validate migration';
            
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                migrationValidationError = err.response.data.detail;
            } else if (err instanceof Error) {
                migrationValidationError = err.message;
            }
        } finally {
            isValidatingMigration = false;
        }
    }

    /**
     * Execute organization migration
     */
    async function executeMigration() {
        if (!migrationTargetOrgSlug || !migrationSourceOrg) {
            migrationError = 'Please select a target organization';
            return;
        }

        if (!migrationValidationResult || !migrationValidationResult.can_migrate) {
            migrationError = 'Please validate migration first';
            return;
        }

        isMigrating = true;
        migrationError = null;
        migrationSuccess = false;

        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = getApiUrl(`/admin/organizations/${migrationSourceOrg.slug}/migrate`);
            const response = await axios.post(apiUrl, {
                target_organization_slug: migrationTargetOrgSlug,
                conflict_strategy: migrationConflictStrategy,
                preserve_admin_roles: migrationPreserveAdminRoles,
                delete_source: migrationDeleteSource
            }, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            migrationReport = response.data;
            migrationSuccess = true;
            
            // Refresh organizations list
            fetchOrganizations();
            
            // Close modal after 3 seconds if successful
            if (migrationSuccess) {
                setTimeout(() => {
                    closeMigrationModal();
                }, 3000);
            }
        } catch (err) {
            console.error('Error executing migration:', err);
            migrationError = 'Failed to migrate organization';
            
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                migrationError = err.response.data.detail;
            } else if (err instanceof Error) {
                migrationError = err.message;
            }
        } finally {
            isMigrating = false;
        }
    }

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

    // --- Presentation helpers ---
    /**
     * A string from the catalogue, with its English text as the fallback.
     * @param {string} key
     * @param {string} fallback
     * @returns {string}
     */
    const t = (key, fallback) => (localeLoaded ? $_(key, { default: fallback }) : fallback);

    /**
     * The signed-in administrator's own row: it cannot be selected, disabled or acted as.
     * @param {any} row
     */
    const isSelf = (row) => !!(currentUserData && currentUserData.email === row.email);

    /** The sections of the page, in the order of the navigation. A user's detail belongs to Users. */
    let sections = $derived(
        /** @type {{ id: string, label: string, description: string, show?: () => void }[]} */ ([
            { id: 'dashboard', label: t('admin.tabs.dashboard', 'Dashboard'), description: t('admin.descriptions.dashboard', 'Overview of your LAMB platform statistics.'), show: showDashboard },
            { id: 'users', label: t('admin.tabs.users', 'Users'), description: t('admin.descriptions.users', 'Every account on the platform: create users, reset passwords, enable or disable access.'), show: showUsers },
            { id: 'organizations', label: t('admin.tabs.organizations', 'Organizations'), description: t('admin.descriptions.organizations', 'Organizations keep their own users, assistants and configuration.'), show: showOrganizations },
            { id: 'lti-settings', label: t('admin.tabs.ltiSettings', 'LTI Settings'), description: t('admin.descriptions.ltiSettings', 'How learning platforms such as Moodle connect to LAMB.'), show: showLtiSettings },
            { id: 'cost-management', label: t('admin.tabs.costManagement', 'Cost Management'), description: t('admin.costManagement.subtitle', 'Token usage and estimated cost per assistant across the platform.'), show: showCostManagement },
            { id: 'user-detail', label: t('admin.tabs.users', 'Users'), description: t('admin.descriptions.userDetail', 'What this user owns and what is shared with them.') }
        ])
    );
    let activeSection = $derived(/** @type {string} */ (currentView) === 'user-detail' ? 'users' : currentView);

    // Organizations: a search over the list already loaded (name or slug)
    let orgSearch = $state('');
    let filteredOrganizations = $derived(
        organizations.filter((org) => {
            const query = orgSearch.trim().toLowerCase();
            return !query || (org.name || '').toLowerCase().includes(query) || (org.slug || '').toLowerCase().includes(query);
        })
    );

    let migrationCanRun = $derived(!!(/** @type {any} */ (migrationValidationResult))?.can_migrate);
</script>

{#snippet sortHeader(/** @type {string} */ column, /** @type {string} */ label)}
    <button
        type="button"
        onclick={() => handleColumnSort(column)}
        class="inline-flex cursor-pointer items-center gap-1 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent {usersSortBy === column ? 'text-ink' : ''}"
    >
        {label}
        {#if usersSortBy === column}<Icon name={usersSortOrder === 'asc' ? 'chevronUp' : 'chevronDown'} size={14} />{/if}
    </button>
{/snippet}

{#snippet userType(/** @type {any} */ user)}
    {#if user.role === 'admin'}
        {t('admin.users.filtersOptions.admin', 'Admin')}
    {:else if user.auth_provider === 'lti_creator'}
        {t('admin.users.filtersOptions.ltiCreator', 'LTI Creator')}
    {:else if user.user_type === 'end_user'}
        {t('admin.users.filtersOptions.endUser', 'End User')}
    {:else if user.organization_role === 'admin' || user.organization_role === 'owner'}
        {t('admin.users.tableValues.orgAdmin', 'Org Admin')}
    {:else}
        {t('admin.users.filtersOptions.creator', 'Creator')}
    {/if}
{/snippet}

{#snippet loading(/** @type {string} */ text)}
    <p class="flex items-center gap-2 py-6 text-sm text-muted" role="status"><Spinner />{text}</p>
{/snippet}

{#snippet meter(/** @type {number} */ percent, /** @type {'danger' | 'warn' | 'ok'} */ level)}
    <div class="h-1.5 w-full overflow-hidden rounded-full bg-sunken">
        <div class="h-1.5 rounded-full {level === 'danger' ? 'bg-danger' : level === 'warn' ? 'bg-warn' : 'bg-accent'}" style="width: {Math.min(100, percent).toFixed(1)}%"></div>
    </div>
{/snippet}

<div class="mx-auto flex w-full max-w-6xl flex-col gap-5">
    <PageHeader title={sections.find((section) => section.id === currentView)?.label ?? t('nav.system', 'System')} description={sections.find((section) => section.id === currentView)?.description ?? ''}>
        {#snippet actions()}
            {#if currentView === 'users'}
                <Button variant="primary" onclick={openCreateUserModal}><Icon name="plus" />{t('admin.users.actions.create', 'Create User')}</Button>
            {:else if currentView === 'organizations'}
                <Button onclick={syncSystemOrganization}><Icon name="refresh" />{t('admin.organizations.actions.syncSystem', 'Sync System')}</Button>
                <Button variant="primary" onclick={openCreateOrgModal}><Icon name="plus" />{t('admin.organizations.actions.create', 'Create Organization')}</Button>
            {:else if currentView === 'cost-management'}
                <Button onclick={fetchCostData} disabled={isLoadingCostData}><Icon name="refresh" />{t('common.refresh', 'Refresh')}</Button>
            {/if}
        {/snippet}
    </PageHeader>

    {#if currentView === 'dashboard'}
        <AdminDashboard
            {systemStats}
            isLoading={isLoadingStats}
            error={statsError}
            {localeLoaded}
            onRefresh={fetchSystemStats}
            onShowUsers={showUsers}
            onShowOrganizations={showOrganizations}
        />
    {:else if currentView === 'users'}
        {#if isLoadingUsers}
            {@render loading(t('admin.users.loading', 'Loading users...'))}
        {:else if usersError}
            <Alert tone="danger" title={t('admin.users.errorTitle', 'Error:')}>
                {usersError}
                {#snippet actions()}
                    <Button size="sm" onclick={fetchUsers}>{t('admin.users.retry', 'Retry')}</Button>
                {/snippet}
            </Alert>
        {:else}
            <FilterBar
                searchPlaceholder={t('admin.users.searchPlaceholder', 'Search users by name, email, organization...')}
                searchValue={usersSearch}
                filters={[
                    {
                        key: 'user_type',
                        label: t('admin.users.filters.type', 'User Type'),
                        options: [
                            { value: 'admin', label: t('admin.users.filtersOptions.admin', 'Admin') },
                            { value: 'creator', label: t('admin.users.filtersOptions.creator', 'Creator') },
                            { value: 'lti_creator', label: t('admin.users.filtersOptions.ltiCreator', 'LTI Creator') },
                            { value: 'end_user', label: t('admin.users.filtersOptions.endUser', 'End User') }
                        ]
                    },
                    {
                        key: 'enabled',
                        label: t('admin.users.filters.status', 'Status'),
                        options: [
                            { value: 'true', label: t('admin.users.filtersOptions.active', 'Active') },
                            { value: 'false', label: t('admin.users.filtersOptions.disabled', 'Disabled') }
                        ]
                    },
                    ...(organizationsForUsers.length > 0 ? [{
                        key: 'organization',
                        label: t('admin.users.table.organization', 'Organization'),
                        options: organizationsForUsers.map(org => ({
                            value: String(org.id),
                            label: org.name
                        }))
                    }] : [])
                ]}
                filterValues={{
                    user_type: usersFilterType,
                    enabled: usersFilterEnabled,
                    organization: usersFilterOrg
                }}
                showSort={false}
                on:searchChange={handleUsersSearchChange}
                on:filterChange={handleUsersFilterChange}
                on:clearFilters={handleUsersClearFilters}
            />

            {#if displayUsers.length === 0}
                <div class="rounded-xl border border-line bg-surface">
                    {#if allUsers.length === 0}
                        <EmptyState title={t('admin.users.noUsers', 'No users found.')} />
                    {:else}
                        <EmptyState title={t('admin.users.resultsCount.noMatch', 'No users match your filters')}>
                            <Button onclick={handleUsersClearFilters}>{t('admin.users.resultsCount.clearFilters', 'Clear filters')}</Button>
                        </EmptyState>
                    {/if}
                </div>
            {:else}
                <!-- The count, or the bulk actions once rows are selected -->
                {#if selectedUsers.length > 0}
                    <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sunken px-3 py-1.5" role="toolbar" aria-label={t('admin.users.bulkActions.label', 'Actions for the selected users')}>
                        <span class="text-sm font-semibold text-ink tabular-nums">
                            {selectedUsers.length === 1
                                ? $_('admin.users.bulkActions.selected', { default: '{count} user selected', values: { count: selectedUsers.length } })
                                : $_('admin.users.bulkActions.selectedPlural', { default: '{count} users selected', values: { count: selectedUsers.length } })}
                        </span>
                        <div class="flex flex-wrap gap-2">
                            <Button size="sm" onclick={handleBulkDisable}>{t('admin.users.bulkActions.disableSelected', 'Disable Selected')}</Button>
                            <Button size="sm" onclick={handleBulkEnable}>{t('admin.users.bulkActions.enableSelected', 'Enable Selected')}</Button>
                            <Button size="sm" variant="ghost" onclick={clearSelection}>{t('admin.users.bulkActions.clear', 'Clear')}</Button>
                        </div>
                    </div>
                {:else}
                    <p class="text-sm text-muted tabular-nums">
                        {#if usersSearch || usersFilterType || usersFilterEnabled || usersFilterOrg}
                            {$_('admin.users.resultsCount.showing', { default: 'Showing {filtered} of {total} users', values: { filtered: usersTotalItems, total: allUsers.length } })}
                        {:else}
                            {$_('admin.users.resultsCount.total', { default: '{count} users', values: { count: usersTotalItems } })}
                        {/if}
                    </p>
                {/if}

                <div class={tableClass.wrap}>
                    <table class={tableClass.table}>
                        <thead>
                            <tr>
                                <th scope="col" class="{tableClass.th} w-px">
                                    <input
                                        type="checkbox"
                                        checked={selectedUsers.length > 0 && selectedUsers.length === users.filter(u => !isSelf(u)).length}
                                        onchange={handleSelectAll}
                                        class="cursor-pointer rounded border-line text-accent focus:ring-accent"
                                        aria-label="Select all users"
                                    />
                                </th>
                                <th scope="col" class={tableClass.th}>
                                    <span class="inline-flex items-center gap-1.5">
                                        {@render sortHeader('name', t('admin.users.table.name', 'Name'))}
                                        <span aria-hidden="true">/</span>
                                        {@render sortHeader('email', t('admin.users.table.email', 'Email'))}
                                    </span>
                                </th>
                                <th scope="col" class="{tableClass.th} hidden lg:table-cell">{t('admin.users.table.userType', 'User Type')}</th>
                                <th scope="col" class={tableClass.th}>{t('admin.users.table.status', 'Status')}</th>
                                <th scope="col" class="{tableClass.th} hidden xl:table-cell" aria-sort={usersSortBy === 'organization.name' ? (usersSortOrder === 'asc' ? 'ascending' : 'descending') : undefined}>
                                    {@render sortHeader('organization.name', t('admin.users.table.organization', 'Organization'))}
                                </th>
                                <th scope="col" class="{tableClass.th} text-right">{t('admin.users.table.actions', 'Actions')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {#each users as user (user.id)}
                                <tr class={tableClass.tr}>
                                    <td class="{tableClass.td} w-px">
                                        <input
                                            type="checkbox"
                                            bind:checked={user.selected}
                                            disabled={isSelf(user)}
                                            class="cursor-pointer rounded border-line text-accent focus:ring-accent disabled:cursor-default disabled:opacity-50"
                                            aria-label={`Select ${user.name}`}
                                        />
                                    </td>
                                    <td class={tableClass.td}>
                                        <!-- `text-brand` is only a hook for the end-to-end tests; the colour is the accent. -->
                                        <button
                                            type="button"
                                            class="text-brand cursor-pointer text-left font-semibold break-words !text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent"
                                            onclick={() => showUserDetail(user.id)}
                                            title={t('admin.users.viewProfile', 'View user profile')}
                                        >
                                            {user.name || '-'}
                                        </button>
                                        <div class="text-xs [overflow-wrap:anywhere] text-muted">{user.email}</div>
                                        <!-- Type and organization have their own columns on wide screens. -->
                                        <div class="text-xs text-muted xl:hidden">
                                            <span class="lg:hidden">{@render userType(user)}{' · '}</span>{user.organization ? user.organization.name || '-' : t('admin.users.tableValues.noOrganization', 'No Organization')}
                                        </div>
                                    </td>
                                    <td class="{tableClass.td} hidden whitespace-nowrap text-muted lg:table-cell">{@render userType(user)}</td>
                                    <td class={tableClass.td}>
                                        {#if user.enabled}
                                            <Badge tone="success" dot>{t('admin.users.filtersOptions.active', 'Active')}</Badge>
                                        {:else}
                                            <Badge dot>{t('admin.users.filtersOptions.disabled', 'Disabled')}</Badge>
                                        {/if}
                                    </td>
                                    <td class="{tableClass.td} hidden xl:table-cell">
                                        {#if user.organization}
                                            <div class="flex flex-wrap items-center gap-1.5">
                                                <span>{user.organization.name || '-'}</span>
                                                {#if user.organization.is_system}<Badge>{t('admin.users.tableValues.system', 'System')}</Badge>{/if}
                                            </div>
                                        {:else}
                                            <span class="text-muted">{t('admin.users.tableValues.noOrganization', 'No Organization')}</span>
                                        {/if}
                                    </td>
                                    <td class={tableClass.td}>
                                        <div class="flex flex-wrap justify-end gap-1 sm:flex-nowrap">
                                            <!-- Change password (not for LTI users) -->
                                            {#if user.auth_provider !== 'lti_creator'}
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    iconOnly
                                                    title={t('admin.users.actions.changePassword', 'Change Password')}
                                                    aria-label={t('admin.users.actions.changePassword', 'Change Password')}
                                                    onclick={() => openChangePasswordModal(user.email, user.name)}
                                                >
                                                    <Icon name="key" size={15} />
                                                </Button>
                                            {/if}
                                            <!-- Act as this creator (#523) -->
                                            {#if !isSelf(user) && user.role !== 'admin'}
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    iconOnly
                                                    title={takeoverText($takeoverLocale).actAsTitle}
                                                    aria-label={`${takeoverText($takeoverLocale).actAs} ${user.name || user.email}`}
                                                    onclick={() => actAs(user)}
                                                >
                                                    <Icon name="user" size={15} />
                                                </Button>
                                            {/if}
                                            {#if !isSelf(user)}
                                                {#if user.enabled}
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        iconOnly
                                                        title={t('admin.users.actions.disable', 'Disable User')}
                                                        aria-label={t('admin.users.actions.disable', 'Disable User')}
                                                        onclick={() => toggleUserStatusAdmin(user)}
                                                    >
                                                        <Icon name="lock" size={15} />
                                                    </Button>
                                                {:else}
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        iconOnly
                                                        title={t('admin.users.actions.enable', 'Enable User')}
                                                        aria-label={t('admin.users.actions.enable', 'Enable User')}
                                                        onclick={() => toggleUserStatusAdmin(user)}
                                                    >
                                                        <Icon name="check" size={15} />
                                                    </Button>
                                                    <!-- Only a disabled user can be deleted -->
                                                    <Button variant="ghost" size="sm" iconOnly title="Delete User" aria-label="Delete User" onclick={() => showDeleteDialog(user)}>
                                                        <Icon name="trash" size={15} />
                                                    </Button>
                                                {/if}
                                            {/if}
                                        </div>
                                    </td>
                                </tr>
                            {/each}
                        </tbody>
                    </table>
                </div>

                <Pagination
                    currentPage={usersPage}
                    totalPages={usersTotalPages}
                    totalItems={usersTotalItems}
                    itemsPerPage={usersPerPage}
                    itemsPerPageOptions={[10, 25, 50, 100]}
                    on:pageChange={handleUsersPageChange}
                    on:itemsPerPageChange={handleUsersPerPageChange}
                />
            {/if}
        {/if}
    {:else if currentView === 'organizations'}
        {#if isLoadingOrganizations}
            {@render loading(t('admin.organizations.loading', 'Loading organizations...'))}
        {:else if organizationsError}
            <Alert tone="danger" title={t('admin.organizations.errorTitle', 'Error:')}>
                {organizationsError}
                {#snippet actions()}
                    <Button size="sm" onclick={fetchOrganizations}>{t('admin.organizations.retry', 'Retry')}</Button>
                {/snippet}
            </Alert>
        {:else if organizations.length === 0}
            <div class="rounded-xl border border-line bg-surface">
                <EmptyState title={t('admin.organizations.noOrganizations', 'No organizations found.')} />
            </div>
        {:else}
            <FilterBar
                searchPlaceholder={t('admin.organizations.searchPlaceholder', 'Search organizations...')}
                searchValue={orgSearch}
                showSort={false}
                on:searchChange={(event) => (orgSearch = event.detail.value)}
                on:clearFilters={() => (orgSearch = '')}
            />

            {#if filteredOrganizations.length === 0}
                <div class="rounded-xl border border-line bg-surface">
                    <EmptyState title={t('admin.organizations.noMatch', 'No organizations match your search.')}>
                        <Button onclick={() => (orgSearch = '')}>{t('admin.users.resultsCount.clearFilters', 'Clear filters')}</Button>
                    </EmptyState>
                </div>
            {:else}
                <div class={tableClass.wrap}>
                    <table class={tableClass.table}>
                        <thead>
                            <tr>
                                <th scope="col" class={tableClass.th}>{t('admin.organizations.table.name', 'Name')}</th>
                                <th scope="col" class={tableClass.th}>{t('admin.organizations.table.status', 'Status')}</th>
                                <th scope="col" class="{tableClass.th} text-right">{t('admin.organizations.table.actions', 'Actions')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {#each filteredOrganizations as org (org.id)}
                                <tr class={tableClass.tr}>
                                    <td class={tableClass.td}>
                                        <button
                                            type="button"
                                            class="cursor-pointer text-left font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent"
                                            onclick={() => administerOrganization(org)}
                                            title="Go to organization settings"
                                        >
                                            {org.name || '-'}
                                        </button>
                                        {#if org.is_system}<Badge class="ml-1 align-middle">System</Badge>{/if}
                                        <!-- Slug and type: the slug is what the organization is known by in addresses. -->
                                        <div class="text-xs text-muted">
                                            <span class="font-mono [overflow-wrap:anywhere]">{org.slug}</span>{#if !org.is_system}{' · Regular'}{/if}
                                        </div>
                                    </td>
                                    <td class={tableClass.td}>
                                        <Badge tone={org.status === 'active' ? 'success' : 'warn'} dot>{org.status}</Badge>
                                    </td>
                                    <td class={tableClass.td}>
                                        <div class="flex flex-wrap items-center justify-end gap-1 sm:flex-nowrap">
                                            <Button variant="ghost" size="sm" iconOnly title="Manage Organization" aria-label="Manage Organization" onclick={() => administerOrganization(org)}>
                                                <Icon name="settings" size={15} />
                                            </Button>
                                            {#if !org.is_system}
                                                <Button variant="ghost" size="sm" iconOnly title="Manage Members & Roles" aria-label="Manage Members & Roles" onclick={() => openMembersModal(org)}>
                                                    <Icon name="users" size={15} />
                                                </Button>
                                            {/if}
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                iconOnly
                                                title={t('admin.organizations.actions.viewConfig', 'View Configuration')}
                                                aria-label={t('admin.organizations.actions.viewConfig', 'View Configuration')}
                                                onclick={() => openViewConfigModal(org)}
                                            >
                                                <Icon name="eye" size={15} />
                                            </Button>
                                            {#if !org.is_system}
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    iconOnly
                                                    title={t('admin.organizations.actions.migrate', 'Migrate Organization')}
                                                    aria-label={t('admin.organizations.actions.migrate', 'Migrate Organization')}
                                                    onclick={() => openMigrationModal(org)}
                                                >
                                                    <Icon name="arrowRight" size={15} />
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    iconOnly
                                                    title={t('admin.organizations.actions.delete', 'Delete Organization')}
                                                    aria-label={t('admin.organizations.actions.delete', 'Delete Organization')}
                                                    onclick={() => deleteOrganization(org.slug)}
                                                >
                                                    <Icon name="trash" size={15} />
                                                </Button>
                                            {/if}
                                        </div>
                                    </td>
                                </tr>
                            {/each}
                        </tbody>
                    </table>
                </div>
            {/if}
        {/if}
    {:else if currentView === 'lti-settings'}
        <LtiAccessSettings global={true} />

        {#if isLoadingLtiGlobal}
            {@render loading('Loading LTI configuration...')}
        {:else}
            {#if ltiGlobalError}<Alert tone="danger" title="Error:">{ltiGlobalError}</Alert>{/if}
            {#if ltiGlobalSuccess}<Alert tone="success" title="Success!">{ltiGlobalSuccess}</Alert>{/if}

            <div class="flex max-w-3xl flex-col gap-5">
                <Card title="LTI Tool Configuration">
                    <div class="flex flex-col gap-4">
                        <p class="text-sm text-muted">Use these values when creating an External Tool (LTI 1.1) in your LMS (Moodle, Canvas, etc.).</p>

                        <Field id="lti-launch-url" label="Launch URL" help="This is the URL the LMS sends the LTI launch POST to.">
                            <div class="flex items-center gap-2">
                                <input id="lti-launch-url" type="text" readonly value={ltiLaunchUrl()} class="{inputClass} min-w-0 flex-1 bg-canvas font-mono text-xs select-all" />
                                <Button onclick={() => copyToClipboard(ltiLaunchUrl(), 'url')}>
                                    <Icon name={ltiCopied === 'url' ? 'check' : 'copy'} size={15} />{ltiCopied === 'url' ? 'Copied' : 'Copy'}
                                </Button>
                            </div>
                        </Field>

                        <Field id="lti-display-key" label="Consumer Key">
                            <div class="flex items-center gap-2">
                                <input id="lti-display-key" type="text" readonly value={ltiGlobalConfig.oauth_consumer_key || '(not set)'} class="{inputClass} min-w-0 flex-1 bg-canvas font-mono text-xs select-all" />
                                <Button onclick={() => copyToClipboard(ltiGlobalConfig.oauth_consumer_key || '', 'key')} disabled={!ltiGlobalConfig.oauth_consumer_key}>
                                    <Icon name={ltiCopied === 'key' ? 'check' : 'copy'} size={15} />{ltiCopied === 'key' ? 'Copied' : 'Copy'}
                                </Button>
                            </div>
                        </Field>

                        <div class="flex flex-col gap-1.5">
                            <p class="text-sm font-semibold text-ink">Shared Secret</p>
                            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                                {#if ltiHasSecret}
                                    <Badge tone="success" dot>Configured ({ltiGlobalConfig.oauth_consumer_secret_masked})</Badge>
                                {:else}
                                    <Badge tone="warn" dot>Not set — configure below</Badge>
                                {/if}
                                <span class="text-xs text-muted">
                                    Source: {ltiGlobalConfig.source === 'database' ? 'Database' : '.env file'}
                                    {#if ltiGlobalConfig.updated_at}
                                        &middot; Updated {new Date(ltiGlobalConfig.updated_at * 1000).toLocaleDateString()}
                                    {/if}
                                </span>
                            </div>
                            <p class="text-xs text-muted">The secret is never displayed in full. Enter it in your LMS exactly as configured below.</p>
                        </div>
                    </div>
                </Card>

                <Card title="Edit LTI Credentials">
                    <div class="flex flex-col gap-4">
                        <p class="text-sm text-muted">
                            Change the consumer key or secret. Saving stores them in the database and overrides any <code class="font-mono text-xs">.env</code> values.
                        </p>

                        <Field id="lti-global-key" label="OAuth Consumer Key" help="The LMS sends this as oauth_consumer_key. Must match on both sides.">
                            <input id="lti-global-key" type="text" bind:value={ltiGlobalForm.consumer_key} placeholder="e.g., lamb" class={inputClass} />
                        </Field>

                        <Field id="lti-global-secret" label="OAuth Shared Secret" help="Used to sign and verify LTI launch requests (HMAC-SHA1). Must match in the LMS.">
                            <div class="flex items-center gap-2">
                                <input
                                    id="lti-global-secret"
                                    type={showLtiSecret && ltiGlobalForm.consumer_secret ? 'text' : 'password'}
                                    bind:value={ltiGlobalForm.consumer_secret}
                                    placeholder={ltiHasSecret ? '••••••••  (leave blank to keep current)' : 'Enter a strong secret key'}
                                    class="{inputClass} min-w-0 flex-1"
                                />
                                {#if ltiGlobalForm.consumer_secret}
                                    <Button iconOnly onclick={() => (showLtiSecret = !showLtiSecret)} title={showLtiSecret ? 'Hide secret' : 'Show secret'} aria-label={showLtiSecret ? 'Hide secret' : 'Show secret'} aria-pressed={showLtiSecret}>
                                        <Icon name="eye" size={16} />
                                    </Button>
                                {/if}
                            </div>
                        </Field>

                        <div>
                            <Button variant="primary" onclick={saveLtiGlobalConfig} disabled={!ltiGlobalDirty}>Save LTI Configuration</Button>
                        </div>
                    </div>
                </Card>

                <Card title="How the Unified LTI Endpoint Works">
                    <ol class="flex list-decimal flex-col gap-1.5 pl-5 text-sm text-muted">
                        <li>In your LMS, create a new <strong class="font-semibold text-ink">External Tool (LTI 1.1)</strong>.</li>
                        <li>Paste the <strong class="font-semibold text-ink">Launch URL</strong>, <strong class="font-semibold text-ink">Consumer Key</strong>, and <strong class="font-semibold text-ink">Secret</strong> from above.</li>
                        <li>When an <strong class="font-semibold text-ink">instructor</strong> launches the tool for the first time, they choose which assistants to assign.</li>
                        <li>Subsequent <strong class="font-semibold text-ink">student</strong> launches go directly to Open WebUI with those assistants available.</li>
                    </ol>
                </Card>
            </div>
        {/if}

        <Lti13Settings />
    {:else if currentView === 'cost-management'}
        {#if isLoadingCostData}
            {@render loading(t('admin.costManagement.loading', 'Loading usage data...'))}
        {:else if costDataError}
            <Alert tone="danger" title={t('admin.costManagement.errorTitle', 'Error:')}>
                {costDataError}
                {#snippet actions()}
                    <Button size="sm" onclick={fetchCostData}>{t('admin.costManagement.retry', 'Retry')}</Button>
                {/snippet}
            </Alert>
        {:else}
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div class="flex flex-col gap-2 rounded-xl border border-line bg-surface px-5 py-4">
                    <span class="text-sm font-semibold text-ink">Total Estimated Cost</span>
                    <span class="text-2xl leading-none font-bold text-ink tabular-nums">${costTotals.total_cost.toFixed(4)}</span>
                </div>
                <div class="flex flex-col gap-2 rounded-xl border border-line bg-surface px-5 py-4">
                    <span class="text-sm font-semibold text-ink">Total Tokens</span>
                    <span class="text-2xl leading-none font-bold text-ink tabular-nums">{costTotals.total_tokens.toLocaleString()}</span>
                    <span class="text-xs text-muted tabular-nums">Prompt: {costTotals.prompt_tokens.toLocaleString()} · Completion: {costTotals.completion_tokens.toLocaleString()}</span>
                </div>
                <div class="flex flex-col gap-2 rounded-xl border border-line bg-surface px-5 py-4">
                    <span class="text-sm font-semibold text-ink">{t('home.dashboard.assistants', 'Assistants')}</span>
                    <span class="text-2xl leading-none font-bold text-ink tabular-nums">{costData.length}</span>
                    <span class="text-xs text-muted tabular-nums">{costData.filter(a => a.quota_exceeded).length} quota exceeded</span>
                </div>
            </div>

            <div class="relative sm:max-w-md">
                <span class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-muted"><Icon name="search" /></span>
                <input
                    type="text"
                    bind:value={costSearch}
                    placeholder="Search by assistant name, owner, organization or model..."
                    aria-label="Search by assistant name, owner, organization or model..."
                    class="{inputClass} h-9 pl-9"
                />
            </div>

            {#if filteredCostData.length === 0}
                <div class="rounded-xl border border-line bg-surface">
                    <EmptyState title={costData.length === 0 ? t('admin.costManagement.noData', 'No assistants found.') : 'No assistants match your search.'} />
                </div>
            {:else}
                <div class={tableClass.wrap}>
                    <table class={tableClass.table}>
                        <thead>
                            <tr>
                                <th scope="col" class={tableClass.th}>{t('admin.costManagement.table.assistant', 'Assistant')}</th>
                                <th scope="col" class="{tableClass.th} hidden md:table-cell">{t('admin.costManagement.table.model', 'Model')}</th>
                                <th scope="col" class="{tableClass.th} hidden text-right sm:table-cell">{t('admin.costManagement.table.tokens', 'Tokens')}</th>
                                <th scope="col" class="{tableClass.th} text-right whitespace-normal!">{t('admin.costManagement.table.cost', 'Estimated Cost')}</th>
                                <th scope="col" class={tableClass.th}>{t('admin.costManagement.table.quota', 'Quota')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {#each filteredCostData as assistant (assistant.id)}
                                {@const totalTokens = assistant.prompt_tokens + assistant.completion_tokens}
                                <tr class={tableClass.tr}>
                                    <td class={tableClass.td}>
                                        <button
                                            type="button"
                                            class="cursor-pointer text-left font-semibold [overflow-wrap:anywhere] text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent"
                                            onclick={() => openQuotaEditModal(assistant)}
                                            title="Click to edit quota"
                                        >
                                            {assistant.name}
                                        </button>
                                        <div class="text-xs [overflow-wrap:anywhere] text-muted">{assistant.owner}{#if assistant.organization_name}{' · '}{assistant.organization_name}{/if}</div>
                                        <!-- Model and tokens have their own columns on wider screens. -->
                                        <div class="font-mono text-xs [overflow-wrap:anywhere] text-muted md:hidden">{assistant.model_name || '—'}</div>
                                        <div class="text-xs text-muted tabular-nums sm:hidden">{totalTokens.toLocaleString()} {t('admin.costManagement.table.tokensUnit', 'tokens')}</div>
                                    </td>
                                    <td class="{tableClass.td} hidden md:table-cell">
                                        <div class="max-w-40 truncate font-mono text-xs text-muted xl:max-w-56" title={assistant.model_name || ''}>{assistant.model_name || '—'}</div>
                                    </td>
                                    <td class="{tableClass.td} hidden text-right tabular-nums sm:table-cell">
                                        <div class="text-muted">{totalTokens.toLocaleString()}</div>
                                        <div class="text-xs text-muted"><span class="whitespace-nowrap">{assistant.prompt_tokens.toLocaleString()} {t('admin.costManagement.table.tokensIn', 'in')}</span> · <span class="whitespace-nowrap">{assistant.completion_tokens.toLocaleString()} {t('admin.costManagement.table.tokensOut', 'out')}</span></div>
                                    </td>
                                    <td class="{tableClass.td} text-right font-semibold tabular-nums {assistant.cost_usd > 0 ? '' : 'text-muted'}">${assistant.cost_usd.toFixed(4)}</td>
                                    <td class={tableClass.td}>
                                        <div class="flex min-w-24 flex-col items-start gap-1">
                                            {#if assistant.quota_exceeded}
                                                <Badge tone="danger" dot>{t('admin.costManagement.quota.exceeded', 'Exceeded')}</Badge>
                                            {:else if assistant.quota_enabled}
                                                <Badge tone="success" dot>{t('admin.costManagement.quota.active', 'Active')}</Badge>
                                            {:else}
                                                <Badge dot>{t('admin.costManagement.quota.disabled', 'Disabled')}</Badge>
                                            {/if}
                                            {#if assistant.quota_enabled && assistant.cost_limit_usd != null}
                                                {@const tablePct = (assistant.cost_usd / assistant.cost_limit_usd) * 100}
                                                {@const hasAlert = assistant.alert_thresholds && assistant.alert_thresholds.some((/** @type {number} */ threshold) => threshold <= tablePct)}
                                                {@render meter(tablePct, assistant.quota_exceeded ? 'danger' : hasAlert ? 'warn' : 'ok')}
                                                <span class="text-xs text-muted tabular-nums">${assistant.cost_limit_usd.toFixed(2)} · <span class="whitespace-nowrap">{tablePct.toFixed(1)}% used</span></span>
                                            {:else if !assistant.quota_enabled}
                                                <span class="text-xs text-muted">{t('admin.costManagement.quota.noQuota', 'No quota')}</span>
                                            {/if}
                                        </div>
                                    </td>
                                </tr>
                            {/each}
                        </tbody>
                    </table>
                </div>
            {/if}
        {/if}
    {:else if currentView === 'user-detail'}
        <div>
            <Button variant="ghost" onclick={showUsers}><Icon name="arrowLeft" />{t('admin.users.backToList', 'Back to Users')}</Button>
        </div>
        <UserDashboard
            profile={userDetailProfile}
            isLoading={isLoadingUserDetail}
            error={userDetailError}
            onRetry={() => { if (userDetailId) fetchUserDetail(userDetailId); }}
        />
    {/if}
</div>

<!-- Change Password Modal (Shared Component) -->
<ChangePasswordModal
    isOpen={isChangePasswordModalOpen}
    userName={selectedUserName}
    userEmail={passwordChangeData.email}
    newPassword={passwordChangeData.new_password}
    isChanging={isChangingPassword}
    error={changePasswordError}
    success={changePasswordSuccess}
    {localeLoaded}
    onSubmit={handleChangePassword}
    onClose={closeChangePasswordModal}
    onPasswordChange={(pwd) => { passwordChangeData.new_password = pwd; }}
/>

<!-- Create User Modal (Shared Component) -->
<UserForm
    isOpen={isCreateUserModalOpen}
    isSuperAdmin={true}
    {newUser}
    organizations={organizationsForUsers}
    isLoadingOrganizations={isLoadingOrganizationsForUsers}
    organizationsError={organizationsForUsersError}
    isCreating={isCreatingUser}
    error={createUserError}
    success={createUserSuccess}
    {localeLoaded}
    onSubmit={handleCreateUser}
    onClose={closeCreateUserModal}
    onUserChange={(user) => { newUser = user; }}
/>

<!-- Create Organization Modal -->
<OrgForm
    bind:isOpen={isCreateOrgModalOpen}
    {localeLoaded}
    {getAuthToken}
    onSuccess={() => fetchOrganizations()}
    onClose={closeCreateOrgModal}
/>

<!-- Organization configuration, read-only -->
<Dialog
    open={isViewConfigModalOpen && !!selectedOrg}
    title={`Configuration: ${selectedOrg?.name ?? ''} (${selectedOrg?.slug ?? ''})`}
    onclose={closeViewConfigModal}
    size="xl"
    id="org-config"
>
    {#if isLoadingOrgConfig}
        {@render loading('Loading configuration...')}
    {:else if configError}
        <Alert tone="danger" title="Error:">{configError}</Alert>
    {:else if selectedOrgConfig}
        <div class="flex flex-col gap-5">
            {#if selectedOrgConfig.setups}
                <section>
                    <h4 class="mb-2 text-sm font-semibold text-ink">Setups Summary</h4>
                    <ul class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {#each Object.entries(selectedOrgConfig.setups) as [setupName, setup]}
                            <li class="rounded-lg border border-line px-3 py-2">
                                <p class="flex flex-wrap items-center gap-2 font-semibold text-ink">{setup.name || setupName}{#if setup.is_default}<Badge>Default</Badge>{/if}</p>
                                {#if setup.providers}
                                    <p class="text-xs text-muted">Providers: {Object.keys(setup.providers).join(', ') || 'None'}</p>
                                {/if}
                            </li>
                        {/each}
                    </ul>
                </section>
            {/if}

            {#if selectedOrgConfig.features}
                <section>
                    <h4 class="mb-2 text-sm font-semibold text-ink">Features</h4>
                    <ul class="flex flex-wrap gap-2">
                        {#each Object.entries(selectedOrgConfig.features) as [feature, enabled]}
                            <li><Badge tone={enabled ? 'success' : 'neutral'} dot><span class="capitalize">{feature.replace('_', ' ')}</span></Badge></li>
                        {/each}
                    </ul>
                </section>
            {/if}

            {#if selectedOrgConfig.limits && selectedOrgConfig.limits.usage}
                <section>
                    <h4 class="mb-2 text-sm font-semibold text-ink">Usage Limits</h4>
                    <dl class="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-3">
                        <div>
                            <dt class="text-xs text-muted">Tokens/Month</dt>
                            <dd class="tabular-nums">{selectedOrgConfig.limits.usage.tokens_per_month?.toLocaleString() || 'Unlimited'}</dd>
                        </div>
                        <div>
                            <dt class="text-xs text-muted">Max Assistants</dt>
                            <dd class="tabular-nums">{selectedOrgConfig.limits.usage.max_assistants || 'Unlimited'}</dd>
                        </div>
                        <div>
                            <dt class="text-xs text-muted">Storage</dt>
                            <dd class="tabular-nums">{selectedOrgConfig.limits.usage.storage_gb || 'Unlimited'} GB</dd>
                        </div>
                    </dl>
                </section>
            {/if}

            <details>
                <summary class="cursor-pointer text-sm font-semibold text-ink">Configuration JSON</summary>
                <pre class="mt-2 max-h-96 overflow-auto rounded-lg border border-line bg-canvas p-3 font-mono text-xs text-ink"><code>{JSON.stringify(selectedOrgConfig, null, 2)}</code></pre>
            </details>
        </div>
    {/if}
    {#snippet footer()}
        <Button onclick={closeViewConfigModal}>Close</Button>
    {/snippet}
</Dialog>

<!-- Disable User Confirmation Modal (Shared Component) -->
<UserActionModal
    isOpen={showDisableConfirm}
    action="disable"
    isBulk={actionType === 'bulk'}
    targetUser={actionType === 'single' ? targetUser : null}
    selectedCount={selectedUsers.length}
    {localeLoaded}
    onConfirm={confirmDisable}
    onClose={() => { showDisableConfirm = false; }}
/>

<!-- Enable User Confirmation Modal (Shared Component) -->
<UserActionModal
    isOpen={showEnableConfirm}
    action="enable"
    isBulk={actionType === 'bulk'}
    targetUser={actionType === 'single' ? targetUser : null}
    selectedCount={selectedUsers.length}
    {localeLoaded}
    onConfirm={confirmEnable}
    onClose={() => { showEnableConfirm = false; }}
/>

<!-- Delete user: allowed only when the user owns nothing -->
<Dialog open={showDeleteConfirm} title="Delete User" onclose={closeDeleteDialog} id="delete-user">
    {#if isCheckingDependencies}
        {@render loading('Checking user dependencies...')}
    {:else if userDependencies}
        <div class="flex flex-col gap-3">
            <p>
                Are you sure you want to permanently delete <strong class="font-semibold">{deleteTargetUser?.name}</strong> ({deleteTargetUser?.email})?
            </p>

            {#if userDependencies.has_dependencies}
                <Alert tone="danger" title="Cannot delete user - has dependencies:">
                    {#if userDependencies.assistant_count > 0}
                        <p class="mt-2 font-semibold">{userDependencies.assistant_count} Assistant(s):</p>
                        <ul class="list-disc pl-5 text-xs">
                            {#each userDependencies.assistants.slice(0, 5) as assistant}
                                <li>{assistant.name}</li>
                            {/each}
                            {#if userDependencies.assistants.length > 5}
                                <li>... and {userDependencies.assistants.length - 5} more</li>
                            {/if}
                        </ul>
                    {/if}
                    {#if userDependencies.kb_count > 0}
                        <p class="mt-2 font-semibold">{userDependencies.kb_count} Knowledge Base(s):</p>
                        <ul class="list-disc pl-5 text-xs">
                            {#each userDependencies.kbs.slice(0, 5) as kb}
                                <li>{kb.name}</li>
                            {/each}
                            {#if userDependencies.kbs.length > 5}
                                <li>... and {userDependencies.kbs.length - 5} more</li>
                            {/if}
                        </ul>
                    {/if}
                    <p class="mt-2 text-xs">Please delete or reassign these resources before deleting the user.</p>
                </Alert>
            {:else}
                <Alert tone="success">User has no dependencies and can be safely deleted.</Alert>
            {/if}

            <p class="text-xs text-muted"><strong class="font-semibold">Note:</strong> This action cannot be undone.</p>
        </div>
    {/if}
    {#snippet footer()}
        <Button onclick={closeDeleteDialog}>Cancel</Button>
        <Button variant="danger" onclick={confirmDelete} disabled={isCheckingDependencies || (userDependencies && userDependencies.has_dependencies)}>Delete</Button>
    {/snippet}
</Dialog>

<!-- Move an organization's resources into another one -->
<Dialog
    open={isMigrationModalOpen && !!migrationSourceOrg}
    title={t('admin.organizations.migration.title', 'Migrate Organization')}
    onclose={closeMigrationModal}
    busy={isMigrating}
    size="lg"
    id="org-migration"
>
    {#if migrationSourceOrg}
        {@const source = /** @type {any} */ (migrationSourceOrg)}
        {@const validation = /** @type {any} */ (migrationValidationResult)}
        {@const report = /** @type {any} */ (migrationReport)}
        <div class="flex flex-col gap-4">
            <p class="text-muted">
                {t('admin.organizations.migration.description', 'Migrate all resources from')} <strong class="font-semibold text-ink">{source.name}</strong> to another organization.
            </p>

            {#if migrationSuccess && report}
                <Alert tone="success" title={t('admin.organizations.migration.success', 'Migration completed successfully!')}>
                    <p class="mt-2 font-semibold">Resources migrated:</p>
                    <ul class="list-disc pl-5">
                        <li>{report.resources_migrated?.users || 0} users</li>
                        <li>{report.resources_migrated?.assistants || 0} assistants</li>
                        <li>{report.resources_migrated?.templates || 0} templates</li>
                        <li>{report.resources_migrated?.kbs || 0} knowledge bases</li>
                    </ul>
                    {#if report.warnings && report.warnings.length > 0}
                        <p class="mt-2 font-semibold">Warnings:</p>
                        <ul class="list-disc pl-5">
                            {#each report.warnings as warning}
                                <li>{warning}</li>
                            {/each}
                        </ul>
                    {/if}
                </Alert>
            {:else}
                <Field id="target_org_slug" label={t('admin.organizations.migration.targetOrg', 'Target Organization')} required>
                    <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <select id="target_org_slug" bind:value={migrationTargetOrgSlug} class="{inputClass} min-w-0 flex-1" disabled={isValidatingMigration || isMigrating}>
                            <option value="">{t('admin.organizations.migration.selectTarget', 'Select target organization...')}</option>
                            {#each organizations.filter(o => !o.is_system && o.slug !== source.slug) as org}
                                <option value={org.slug}>{org.name} ({org.slug})</option>
                            {/each}
                        </select>
                        <Button onclick={validateMigration} disabled={!migrationTargetOrgSlug || isValidatingMigration || isMigrating}>
                            {#if isValidatingMigration}<Spinner />{/if}
                            {isValidatingMigration ? t('admin.organizations.migration.validating', 'Validating...') : t('admin.organizations.migration.validate', 'Validate Migration')}
                        </Button>
                    </div>
                </Field>

                {#if migrationValidationError}<Alert tone="danger">{migrationValidationError}</Alert>{/if}

                {#if validation && validation.can_migrate}
                    <section>
                        <h4 class="mb-2 text-sm font-semibold text-ink">{t('admin.organizations.migration.resources', 'Resources to Migrate')}</h4>
                        <ul class="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted tabular-nums">
                            <li>{validation.resources?.users || 0} users</li>
                            <li>{validation.resources?.assistants || 0} assistants</li>
                            <li>{validation.resources?.templates || 0} templates</li>
                            <li>{validation.resources?.kbs || 0} knowledge bases</li>
                            <li>{validation.resources?.usage_logs || 0} usage logs</li>
                        </ul>
                    </section>

                    {#if validation.conflicts.assistants.length > 0 || validation.conflicts.templates.length > 0}
                        <Alert tone="warn" title={t('admin.organizations.migration.conflicts', 'Conflicts Detected')}>
                            {#if validation.conflicts.assistants.length > 0}
                                <p class="mt-2">{validation.conflicts.assistants.length} assistant(s) will be renamed:</p>
                                <ul class="list-disc pl-5 text-xs">
                                    {#each validation.conflicts.assistants.slice(0, 3) as conflict}
                                        <li>{conflict.name} (by {conflict.owner})</li>
                                    {/each}
                                    {#if validation.conflicts.assistants.length > 3}
                                        <li>... and {validation.conflicts.assistants.length - 3} more</li>
                                    {/if}
                                </ul>
                            {/if}
                            {#if validation.conflicts.templates.length > 0}
                                <p class="mt-2">{validation.conflicts.templates.length} template(s) will be renamed:</p>
                                <ul class="list-disc pl-5 text-xs">
                                    {#each validation.conflicts.templates.slice(0, 3) as conflict}
                                        <li>{conflict.name} (by {conflict.owner_email})</li>
                                    {/each}
                                    {#if validation.conflicts.templates.length > 3}
                                        <li>... and {validation.conflicts.templates.length - 3} more</li>
                                    {/if}
                                </ul>
                            {/if}
                        </Alert>
                    {/if}

                    <section class="flex flex-col gap-4 border-t border-line pt-4">
                        <h4 class="text-sm font-semibold text-ink">{t('admin.organizations.migration.options', 'Migration Options')}</h4>

                        <Field id="migration-conflict-strategy" label={t('admin.organizations.migration.conflictStrategy', 'Conflict Resolution Strategy')}>
                            <select id="migration-conflict-strategy" bind:value={migrationConflictStrategy} disabled={isMigrating} class={inputClass}>
                                <option value="rename">{t('admin.organizations.migration.rename', 'Rename conflicting resources')}</option>
                                <option value="skip">{t('admin.organizations.migration.skip', 'Skip conflicting resources')}</option>
                                <option value="fail">{t('admin.organizations.migration.fail', 'Fail on conflicts')}</option>
                            </select>
                        </Field>

                        <div class="flex items-start gap-2.5">
                            <input type="checkbox" id="preserve_admin_roles" bind:checked={migrationPreserveAdminRoles} disabled={isMigrating} class="mt-0.5 rounded border-line text-accent focus:ring-accent" />
                            <div class="min-w-0">
                                <label for="preserve_admin_roles" class="cursor-pointer text-sm font-semibold text-ink">{t('admin.organizations.migration.preserveAdminRoles', 'Preserve admin roles from source organization')}</label>
                                <p class="mt-0.5 text-xs text-muted">{t('admin.organizations.migration.preserveAdminRolesHint', 'If unchecked, admins from the source organization will be migrated as regular members. If checked, they will keep their admin privileges in the target organization.')}</p>
                            </div>
                        </div>

                        <div class="flex items-start gap-2.5">
                            <input type="checkbox" id="delete_source" bind:checked={migrationDeleteSource} disabled={isMigrating} class="mt-0.5 rounded border-line text-accent focus:ring-accent" />
                            <div class="min-w-0">
                                <label for="delete_source" class="cursor-pointer text-sm font-semibold text-ink">{t('admin.organizations.migration.deleteSource', 'Delete source organization after migration')}</label>
                                <p class="mt-0.5 text-xs text-muted">{t('admin.organizations.migration.deleteSourceHint', 'If checked, the source organization will be permanently deleted after successful migration. This action cannot be undone.')}</p>
                            </div>
                        </div>
                    </section>

                    {#if migrationError}<Alert tone="danger">{migrationError}</Alert>{/if}
                {/if}
            {/if}
        </div>
    {/if}
    {#snippet footer()}
        <Button onclick={closeMigrationModal} disabled={isMigrating}>{migrationSuccess ? 'Close' : t('admin.organizations.migration.cancel', 'Cancel')}</Button>
        {#if !migrationSuccess && migrationCanRun}
            <Button variant="primary" onclick={executeMigration} disabled={isMigrating}>
                {#if isMigrating}<Spinner />{/if}
                {isMigrating ? t('admin.organizations.migration.migrating', 'Migrating...') : t('admin.organizations.migration.execute', 'Execute Migration')}
            </Button>
        {/if}
    {/snippet}
</Dialog>

<!-- Members of an organization, and who administers it -->
<Dialog
    open={isMembersModalOpen && !!membersModalOrg}
    title={`Members: ${membersModalOrg?.name ?? ''}`}
    onclose={closeMembersModal}
    size="xl"
    id="org-members"
>
    <div class="flex flex-col gap-3">
        <p class="font-mono text-xs text-muted">{membersModalOrg?.slug}</p>

        {#if roleUpdateSuccess}<Alert tone="success">{roleUpdateSuccess}</Alert>{/if}
        {#if membersError}<Alert tone="danger">{membersError}</Alert>{/if}

        {#if isLoadingMembers}
            {@render loading('Loading members...')}
        {:else if orgMembers.length === 0}
            <EmptyState title="No members in this organization." description="Users can join via signup or be assigned by a system admin." />
        {:else}
            <div class={tableClass.wrap}>
                <table class={tableClass.table}>
                    <thead>
                        <tr>
                            <th scope="col" class={tableClass.th}>User</th>
                            <th scope="col" class="{tableClass.th} hidden sm:table-cell">Type</th>
                            <th scope="col" class={tableClass.th}>Role</th>
                            <th scope="col" class="{tableClass.th} hidden sm:table-cell">Status</th>
                            <th scope="col" class="{tableClass.th} text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each orgMembers as member (member.id)}
                            <tr class={tableClass.tr}>
                                <td class={tableClass.td}>
                                    <div class="font-semibold break-words">{member.name || '-'}</div>
                                    <div class="text-xs [overflow-wrap:anywhere] text-muted">{member.email}</div>
                                    <!-- Type and status have their own columns on wider screens. -->
                                    <div class="text-xs text-muted sm:hidden">{member.auth_provider === 'lti_creator' ? 'LTI Creator' : 'Creator'} · {member.enabled ? 'Active' : 'Disabled'}</div>
                                </td>
                                <td class="{tableClass.td} hidden whitespace-nowrap text-muted sm:table-cell">{member.auth_provider === 'lti_creator' ? 'LTI Creator' : 'Creator'}</td>
                                <td class={tableClass.td}>
                                    {#if member.role === 'admin'}
                                        <Badge tone="success">Admin</Badge>
                                    {:else}
                                        <Badge>Member</Badge>
                                    {/if}
                                </td>
                                <td class="{tableClass.td} hidden sm:table-cell">
                                    {#if member.enabled}
                                        <Badge tone="success" dot>Active</Badge>
                                    {:else}
                                        <Badge dot>Disabled</Badge>
                                    {/if}
                                </td>
                                <td class="{tableClass.td} text-right">
                                    {#if member.role === 'admin'}
                                        <Button variant="ghost" size="sm" iconOnly title="Demote to Member" aria-label="Demote" disabled={isUpdatingRole} onclick={() => updateMemberRole(member.id, 'member')}>
                                            <Icon name="chevronDown" size={15} />
                                        </Button>
                                    {:else}
                                        <Button variant="ghost" size="sm" iconOnly title="Promote to Admin" aria-label="Promote" disabled={isUpdatingRole} onclick={() => updateMemberRole(member.id, 'admin')}>
                                            <Icon name="chevronUp" size={15} />
                                        </Button>
                                    {/if}
                                </td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
            <p class="text-xs text-muted">Any user, including LTI Creator users, can be promoted to organization admin.</p>
        {/if}
    </div>
    {#snippet footer()}
        <Button onclick={closeMembersModal}>Close</Button>
    {/snippet}
</Dialog>

<!-- Delete Organization Confirmation Modal -->
<ConfirmationModal
    bind:isOpen={showDeleteOrgModal}
    bind:isLoading={isDeletingOrg}
    title="Delete Organization"
    message={`Are you sure you want to delete organization '${orgToDelete}'? This action cannot be undone and will remove all associated data.`}
    confirmText="Delete"
    variant="danger"
    onconfirm={confirmDeleteOrganization}
    oncancel={cancelDeleteOrganization}
/>

<!-- Notification Modal (replaces browser alert() dialogs) -->
<NotificationModal
    bind:isOpen={notification.isOpen}
    title={notification.title}
    message={notification.message}
    variant={notification.variant}
    onclose={() => { notification.isOpen = false; }}
/>

<!-- Spending limit of one assistant -->
<Dialog open={!!quotaEditAssistant} title="Quota Settings" onclose={closeQuotaEditModal} busy={isSavingQuota} id="quota-edit">
    {#if quotaEditAssistant}
        <div class="flex flex-col gap-4">
            <p class="font-semibold break-all text-ink">{quotaEditAssistant.name}</p>

            <dl class="grid grid-cols-2 gap-3 rounded-lg bg-sunken px-4 py-3">
                <div>
                    <dt class="text-xs text-muted">Current spend</dt>
                    <dd class="font-semibold tabular-nums">${quotaEditAssistant.cost_usd.toFixed(4)}</dd>
                </div>
                <div>
                    <dt class="text-xs text-muted">Total tokens</dt>
                    <dd class="font-semibold tabular-nums">{quotaEditAssistant.total_tokens.toLocaleString()}</dd>
                </div>
                {#if quotaEditAssistant.model_name}
                    <div class="col-span-2">
                        <dt class="text-xs text-muted">Model</dt>
                        <dd class="font-mono text-xs">{quotaEditAssistant.model_name}</dd>
                    </div>
                {/if}
            </dl>

            <form id="quota-form" class="flex flex-col gap-4" onsubmit={(e) => { e.preventDefault(); saveQuota(); }}>
                <div class="flex items-center justify-between gap-4">
                    <div class="min-w-0">
                        <label for="quota-enabled" class="text-sm font-semibold text-ink">Enable quota enforcement</label>
                        <p class="mt-0.5 text-xs text-muted">When enabled, completions are blocked once the limit is reached.</p>
                    </div>
                    <button
                        type="button"
                        id="quota-enabled"
                        role="switch"
                        aria-checked={quotaEditEnabled}
                        onclick={() => { quotaEditEnabled = !quotaEditEnabled; }}
                        class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent {quotaEditEnabled ? 'bg-accent' : 'bg-line'}"
                    >
                        <span class="sr-only">Enable quota</span>
                        <span class="pointer-events-none inline-block h-5 w-5 rounded-full bg-surface transition-transform {quotaEditEnabled ? 'translate-x-5' : 'translate-x-0'}"></span>
                    </button>
                </div>

                <Field id="quota-limit" label="Cost limit (USD)" help="Leave blank for unlimited.">
                    <div class="relative">
                        <span class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-sm text-muted">$</span>
                        <input type="number" id="quota-limit" min="0" step="0.01" placeholder="e.g. 5.00" bind:value={quotaEditLimitStr} disabled={!quotaEditEnabled} class="{inputClass} pl-6" />
                    </div>
                    {#if quotaEditEnabled && quotaEditLimitStr && quotaEditAssistant.cost_usd > 0}
                        {@const limit = parseFloat(quotaEditLimitStr)}
                        {#if !isNaN(limit) && limit > 0}
                            {@const currentPct = (quotaEditAssistant.cost_usd / limit) * 100}
                            {@const breakpoints = String(quotaEditAlertThresholdsStr ?? '').split(',').map(s => parseFloat(s.trim())).filter(p => !isNaN(p))}
                            {@const breached = breakpoints.filter(p => p <= currentPct).sort((a, b) => b - a)[0]}
                            {@const over = quotaEditAssistant.cost_usd >= limit}
                            <div class="flex flex-col gap-1">
                                {@render meter(currentPct, over ? 'danger' : breached ? 'warn' : 'ok')}
                                <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <span class="text-muted tabular-nums">{currentPct.toFixed(1)}% of limit used</span>
                                    {#if over}
                                        <span class="inline-flex items-center gap-1 font-semibold text-danger"><Icon name="warning" size={13} />Limit exceeded</span>
                                    {:else if breached}
                                        <span class="inline-flex items-center gap-1 font-semibold text-warn"><Icon name="warning" size={13} />Threshold {breached}% reached</span>
                                    {/if}
                                </div>
                            </div>
                        {/if}
                    {/if}
                </Field>

                <Field id="quota-alerts" label="Alert thresholds (%)" help="Comma separated percentages. Receive notifications when usage reaches these percentages of the cost limit.">
                    <input type="text" id="quota-alerts" placeholder="e.g. 50, 80" bind:value={quotaEditAlertThresholdsStr} class={inputClass} />
                </Field>

                {#if quotaSaveError}<Alert tone="danger">{quotaSaveError}</Alert>{/if}
                {#if quotaSaveSuccess}<Alert tone="success">{quotaSaveSuccess}</Alert>{/if}
            </form>
        </div>
    {/if}
    {#snippet footer()}
        <Button onclick={closeQuotaEditModal} disabled={isSavingQuota}>Cancel</Button>
        <Button variant="primary" type="submit" form="quota-form" disabled={isSavingQuota}>
            {#if isSavingQuota}<Spinner />Saving...{:else}Save quota{/if}
        </Button>
    {/snippet}
</Dialog>
