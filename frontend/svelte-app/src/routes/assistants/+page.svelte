<script>
    import { showSession, sidebarBusy } from '$lib/stores/aacStore.svelte';
    import { Alert, Badge, Button, Card, CopyField, Icon, Menu, PageHeader, Segmented, Spinner, Tabs } from '$lib/ui';
    import AssistantsList from '$lib/components/AssistantsList.svelte';
    import AssistantForm from '$lib/components/assistants/AssistantForm.svelte'; 
    import AssistantSharingModal from '$lib/components/assistants/AssistantSharingModal.svelte';
    import ChatInterface from '$lib/components/ChatInterface.svelte';
    import ActivityAnalysis from '$lib/components/analytics/ActivityAnalysis.svelte';
    import ChatAnalytics from '$lib/components/analytics/ChatAnalytics.svelte';
    import { _, locale } from '$lib/i18n';
    import { isKbBasedRag } from '$lib/utils/ragProcessorHelpers.js';
    import { user } from '$lib/stores/userStore';
    import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte'; // Generic confirmation modal
    import NotificationModal from '$lib/components/modals/NotificationModal.svelte';
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores'; // Import page store to read URL params
    import { getAssistantById, createAssistant, deleteAssistant, setAssistantPublishStatus } from '$lib/services/assistantService'; // Import service
    import { getKnowledgeBases } from '$lib/services/knowledgeBaseService'; // <<< Import KB service
    import { fetchRubricMarkdown } from '$lib/services/rubricService'; // <<< Import rubric service
    import { goto } from '$app/navigation'; // <<< Add import for goto
    import { base } from '$app/paths'; // <<< Add import for base path
    import { writable } from 'svelte/store'; // Import from svelte/store instead of type import
    import { getConfig, getLambApiUrl } from '$lib/config'; // <<< Import config helper
    import { browser } from '$app/environment'; // <<< Import browser
    import { formatDateForTable } from '$lib/utils/dateHelpers'; // Import date formatting utility
    // Import template store functions
    import {
        currentTab,
        currentTemplates,
        currentLoading,
        userTemplates,
        sharedTemplates,
        loadAllUserTemplates,
        loadAllSharedTemplates,
        switchTab,
        createTemplate,
        updateTemplate,
        deleteTemplate,
        duplicateTemplate,
        toggleSharing,
        selectedTemplateIds,
        toggleTemplateSelection,
        clearSelection,
        exportSelected,
        templateError
    } from '$lib/stores/templateStore';
    import Pagination from '$lib/components/common/Pagination.svelte';
    import FilterBar from '$lib/components/common/FilterBar.svelte';
    import { processListData } from '$lib/utils/listHelpers';
    import { getAssistantMetadataObject, normalizeAssistantData } from '$lib/utils/assistantData';
    import AacTerminal from '$lib/components/aac/AacTerminal.svelte';
    import AssistantTests from '$lib/components/aac/AssistantTests.svelte';
    import { createSession } from '$lib/services/aacService';
    import { openTab, closeTab, setActiveTab, getOpenTabs, getActiveTabId, openTabs as openTabsStore } from '$lib/stores/aacStore.svelte';

    // --- State Management ---
    /** @type {'list' | 'create' | 'detail' | 'shared' | 'templates'} */
    let currentView = $state('list'); // Revert back to 'list'
    /** @type {string | null | undefined} */
    let currentLocale = $state(null);
    /** @type {any | null} */ // Revert to 'any' as workaround for persistent type issues
    let lastAacRequest = '';
    let selectedAssistantData = $state(null);
    /** @type {number | null} */
    let lastAttemptedId = $state(null); // Correct Svelte 5 rune syntax
    let loadingDetail = $state(false); 
    let detailError = $state('');
    /** @type {boolean} */
    let startEditMode = $state(false); // New state for initial edit mode

    // --- Detail View Sub-Tab State ---
    /** @type {'properties' | 'chat' | 'edit' | 'share' | 'analytics' | 'analysis' | 'tests' | 'aac'} */
    let detailSubView = $state($page.url.searchParams.get('startInEdit') === 'true' ? 'edit' : 'properties');

    // --- AAC Agent State ---
    /** @type {string|null} */
    let activeAacSessionId = $state(null);
    /** @type {string} */
    let aacFirstMessage = $state('');
    /** @type {boolean} Whether the terminal should auto-trigger skill startup */
    let aacSkillStartup = $state(false);
    /** @type {boolean} */
    let aacLaunching = $state(false);
    // Subscribe to the openTabs writable store so this list updates when tabs
    // are opened/closed anywhere in the app (#352, H6).
    let aacTabs = $derived($openTabsStore);

    /**
     * Launch an AAC skill session for the current assistant.
     * @param {string} skill
     */
    async function launchAacSkill(skill) {
        if (!selectedAssistantData?.id || aacLaunching || $sidebarBusy) return;
        aacLaunching = true;
        try {
            const lang = currentLocale === 'ca' ? 'Catalan' : currentLocale === 'es' ? 'Spanish' : currentLocale === 'eu' ? 'Basque' : 'English';
            const session = await createSession({
                assistantId: selectedAssistantData.id,
                skill,
                context: { language: lang },
            });
            const title = session.title || skill;
            openTab(session.id, title, selectedAssistantData.id, skill);
            activeAacSessionId = session.id;
            aacFirstMessage = '';
            aacSkillStartup = true;
            showSession(session.id, title, selectedAssistantData.id, skill, true);
        } catch (e) {
            console.error('AAC launch error:', e);
            detailError = `Agent error: ${e.message}`;
        }
        aacLaunching = false;
    }

    /**
     * Switch to an existing AAC session tab.
     * @param {string} sessionId
     */
    function switchToAacTab(sessionId) {
        setActiveTab(sessionId);
        activeAacSessionId = sessionId;
        aacFirstMessage = '';
        aacSkillStartup = false; // Existing session, don't re-trigger startup
        detailSubView = 'aac';
    }

    // --- API Configuration State ---
    let lambServerUrl = $state('');
    // Note: lambApiKey removed for security - now using user authentication tokens
    let userToken = $state('');
    let configError = $state('');

    // --- URL Handling --- 
    /** @type {Function|null} */
    let unsubscribePage = null;


    // --- Delete State ---
    let isDeleteModalOpen = $state(false);
    /** @type {number | null} */
    let assistantToDeleteId = $state(null);
    /** @type {string | null} */
    let assistantToDeleteName = $state(null);
    let isDeletingAssistant = $state(false);
    let deleteError = $state(''); // For errors displayed in the delete modal

    // --- Export State ---
    let isExporting = $state(false);
    /** @type {number | null} */
    let exportingId = $state(null);

    // --- Publish State ---
    let isPublishing = $state(false);
    let publishError = $state('');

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

    // --- Knowledge Base State (for detail view) ---
    /** @type {import('$lib/services/knowledgeBaseService').KnowledgeBase[]} */
	let accessibleKnowledgeBases = $state([]);
	let loadingKnowledgeBases = $state(false);
	let knowledgeBaseError = $state('');
	let kbFetchTriggered = $state(false); // Flag to ensure fetch runs only once per applicable assistant load

    // --- Rubric State (for detail view) ---
    let rubricMarkdown = $state('');
    let loadingRubric = $state(false);
    let rubricError = $state('');
    let rubricFetchTriggered = $state(false);

    // --- Sharing State (for share tab) ---
    let showSharingModal = $state(false);
    let sharedUsers = $state([]);
    let loadingShares = $state(false);
    let canShare = $state(true); // Permission check result
    
    // --- Ownership & Access Level Check ---
    let isOwner = $derived.by(() => {
        if (!selectedAssistantData) return false;
        // Use backend-provided is_owner if available (check for both null and undefined)
        // This must be checked first — LTI creator users may not have $user.email populated
        if (selectedAssistantData.is_owner != null) return selectedAssistantData.is_owner;
        // Fallback to email comparison (only if email is available)
        if (!$user.email) return false;
        return selectedAssistantData.owner === $user.email;
    });
    
    /** @type {'full' | 'read_only' | 'shared' | null} */
    let accessLevel = $derived.by(() => {
        if (!selectedAssistantData) return null;
        return selectedAssistantData.access_level || (isOwner ? 'full' : 'shared');
    });
    
    // Can manage sharing: owner, system admin (read_only on any), or org admin (read_only in org)
    let canManageSharing = $derived.by(() => {
        return isOwner || accessLevel === 'read_only';
    });
    
    // Can view analytics: owner (full), system admin (full), org admin (aggregate stats/timeline only)
    let canViewAnalytics = $derived.by(() => {
        return isOwner || accessLevel === 'read_only';
    });
    
    // Can delete: owner or system admin
    let canDelete = $derived.by(() => {
        if (isOwner) return true;
        // System admins have read_only access_level but can delete
        // Check OWI admin role from login data
        return $user.data?.role === 'admin';
    });

    // --- Templates View State ---
    let templatesView = $state('list'); // 'list' | 'create' | 'edit' | 'view'
    let editingTemplate = $state(null);
    let showDeleteTemplateModal = $state(false);
    let templateToDelete = $state(null);
    let templateFormData = $state({
        name: '',
        description: '',
        system_prompt: '',
        prompt_template: '',
        is_shared: false
    });
    // Client-side filtering/sorting/pagination state for templates
    let displayTemplates = $state([]);
    let templatesSearchTerm = $state('');
    let templatesSortBy = $state('updated_at');
    let templatesSortOrder = $state('desc');
    let templatesCurrentPage = $state(1);
    let templatesItemsPerPage = $state(10);
    let templatesTotalPages = $state(1);
    let templatesTotalItems = $state(0);

    // --- Functions --- 
    /** Sets the view to the assistant creation form */
    function showCreateForm() {
        console.log("Navigating to create form");
        selectedAssistantData = null; // Clear any selected data
        lastAttemptedId = null; // Reset guard to allow re-fetching same assistant later
        currentView = 'create';
        startEditMode = false; // Ensure not starting in edit for create
        // Navigate to assistants path with query param
        goto(`${base}/assistants?view=create`, { replaceState: true });
    }

    /** Sets the view back to the list */
    function showList() {
        console.log("Navigating back to list view (assistants base path)");
        currentView = 'list';
        startEditMode = false; // Ensure not starting in edit for list
        // Navigate to assistants base path without query params
        goto(`${base}/assistants`, { replaceState: true });
    }

    /** Sets the view to shared assistants */
    function showSharedAssistants() {
        console.log("Navigating to shared assistants view");
        selectedAssistantData = null; // Clear any selected data
        lastAttemptedId = null; // Reset guard to allow re-fetching same assistant later
        currentView = 'shared';
        startEditMode = false;
        // Navigate to assistants path with shared view query param
        goto(`${base}/assistants?view=shared`, { replaceState: true });
    }

    /** Sets the view to templates */
    function showTemplates() {
        console.log("Navigating to templates view");
        selectedAssistantData = null; // Clear any selected data
        lastAttemptedId = null; // Reset guard to allow re-fetching same assistant later
        currentView = 'templates';
        startEditMode = false;
        // Navigate to assistants path with templates view query param
        // Prompt templates have their own section; old links keep working.
        goto(`${base}/prompt-templates`, { replaceState: true });
    }

    /** Fetches assistant details */
    /**
     * @param {number} id
     * @param {boolean} forceRefresh - Force refresh even if ID is the same (used after updates)
     */
    // Tag every fetchAssistantDetail call so a slow earlier request that
    // resolves AFTER a newer one cannot overwrite the now-current selection
    // with stale data. (#352, M12)
    let detailFetchSeq = 0;

    async function fetchAssistantDetail(id, forceRefresh = false) {
        if (lastAttemptedId === id && !forceRefresh) return; // Skip if same ID unless forcing refresh
        lastAttemptedId = id;
        const mySeq = ++detailFetchSeq;
        // startEditMode is already set by the subscription callback
        loadingDetail = true;
        detailError = '';
        selectedAssistantData = null;
        currentView = 'detail';

        try {
            console.log(`Fetching assistant ID: ${id}.`); // Removed edit log here
            const assistantData = await getAssistantById(id);
            if (mySeq !== detailFetchSeq) return; // a newer fetch has started — drop ours
            if (assistantData) {
                const fullAssistantData = {
                    ...normalizeAssistantData(assistantData),
                    id: assistantData.id.toString() // Ensure ID is string and overwrites any potential callback ID
                };
                selectedAssistantData = fullAssistantData;
                console.log("Assigned selectedAssistantData:", selectedAssistantData);
                // Update URL (remove startInEdit param if it was there) - this is fine now
                goto(`${base}/assistants?view=detail&id=${id}&aacTab=${$page.url.searchParams.get("aacTab") || "properties"}&aacRequest=${$page.url.searchParams.get("aacRequest") || ""}&analysisReport=${encodeURIComponent($page.url.searchParams.get("analysisReport") || "")}`, { replaceState: true, noScroll: true });
            } else {
                detailError = $_('assistant_not_found', { values: { id } });
                console.error(detailError);
                showList();
            }
        } catch (error) {
            if (mySeq !== detailFetchSeq) return;
            if (error instanceof Error && error.message.startsWith('Session expired')) return;
            console.error('Error fetching assistant details:', error);
            detailError = error instanceof Error ? error.message : $_('error_fetching_assistant');
            showList();
        } finally {
            if (mySeq === detailFetchSeq) loadingDetail = false;
        }
    }

    // --- Lifecycle --- 
    onMount(() => {
        console.log("Assistants page mounted");
        // Load config
        try {
            const config = getConfig();
            console.log('[DEBUG] Assistants page onMount: Config object received:', JSON.stringify(config, null, 2));
            if (config && config.api && config.api.baseUrl) {
                lambServerUrl = config.api.lambServer.replace(/\/$/, ''); // Remove trailing slash  
                console.log("LAMB config loaded for chat - API URL:", lambServerUrl);
                console.log("LAMB config loaded for chat - Using user authentication");
            } else {
                throw new Error('Missing required LAMB configuration (baseUrl).');
            }
        } catch (error) {
            configError = error instanceof Error ? error.message : 'Failed to load LAMB configuration.';
            console.error(configError);
            // Optionally disable chat tab if config fails
        }

        // Initialize user token from localStorage
        if (browser) {
            userToken = localStorage.getItem('userToken') || '';
            if (userToken) {
                console.log("User token loaded for chat authentication");
            } else {
                console.warn("No user token found - chat functionality may be limited");
            }
        }

        // Trigger KB fetch on mount to ensure auto-registration happens
        // This ensures existing KBs get registered in kb_registry table
        // Fire and forget - don't await to avoid blocking page initialization
        if (browser && userToken) {
            console.log("Triggering initial KB fetch for auto-registration");
            getKnowledgeBases()
                .then(() => console.log("Initial KB fetch completed successfully"))
                .catch(err => console.warn("Initial KB fetch failed (non-critical):", err));
        }

        currentLocale = $locale ?? null; // Handle potential undefined value from $locale

        unsubscribePage = page.subscribe(currentPage => {
            const viewParam = currentPage.url.searchParams.get('view');
            const idParam = currentPage.url.searchParams.get('id');
            const requestedAacTab = currentPage.url.searchParams.get("aacTab");
            const aacRequest = currentPage.url.searchParams.get("aacRequest") || "";
            if (["properties", "tests", "chat", "activity", "analysis", "edit"].includes(requestedAacTab)) detailSubView = requestedAacTab === "activity" ? "analytics" : requestedAacTab;
            const startInEditParam = currentPage.url.searchParams.get('startInEdit');
            console.log(`[+page.svelte] URL Params: view=${viewParam}, id=${idParam}, startInEdit=${startInEditParam}`);
            
            const requestedStartEdit = startInEditParam === 'true';
            console.log(`[+page.svelte] requestedStartEdit evaluated to: ${requestedStartEdit}`);

            if (viewParam === 'create') {
                if (currentView !== 'create') {
                    console.log("URL indicates 'create' view.");
                    showCreateForm();
                }
            } else if (viewParam === 'shared') {
                if (currentView !== 'shared') {
                    console.log("URL indicates 'shared' view.");
                    showSharedAssistants();
                }
            } else if (viewParam === 'templates') {
                if (currentView !== 'templates') {
                    console.log("URL indicates 'templates' view.");
                    showTemplates();
                }
            } else if (viewParam === 'detail' && idParam) { 
                const assistantId = parseInt(idParam, 10);
                if (!isNaN(assistantId)) {
                    // Always update the desired edit mode state based on the URL
                    startEditMode = requestedStartEdit;
                    console.log(`[+page.svelte] Set startEditMode state to: ${startEditMode}`);

                    // Set the view to detail if not already there
                    if (currentView !== 'detail') {
                        currentView = 'detail';
                        detailSubView = ['properties', 'tests', 'chat', 'activity', 'analysis', 'edit'].includes(requestedAacTab) ? (requestedAacTab === 'activity' ? 'analytics' : requestedAacTab) : 'properties'; // URL-selected workspace tab
                    }
                    
                    // Fetch only if the ID is different from the currently loaded one
                    if (selectedAssistantData?.id !== assistantId.toString() || aacRequest !== lastAacRequest) {
                        lastAacRequest = aacRequest;
                        console.log(`[+page.svelte] Fetching detail for new ID: ${assistantId}`); 
                        fetchAssistantDetail(assistantId); // Call without edit flag
                    } else {
                         console.log(`[+page.svelte] ID ${assistantId} already loaded. Skipping fetch.`);
                         // Ensure loading state is false if we skip fetch but are in detail view
                         loadingDetail = false;
                    }
                } else {
                    console.warn('Invalid assistant ID in URL parameter.');
                    showList();
                }
            } else if (currentView !== 'list') {
                console.log("URL indicates 'list' view.");
                showList();
            }
        });
    });

    onDestroy(() => {
        console.log("Assistants page unmounting");
        if (unsubscribePage) {
            unsubscribePage();
        }
    });

    // --- Reactive Effects --- 
    $effect(() => {
        // Update locale if it changes in the store
        if (($locale ?? null) !== currentLocale) { // Also handle potential undefined here
            console.log(`Locale changed from ${currentLocale} to ${$locale}`);
            currentLocale = $locale ?? null;
        }
    });

    // Effect to handle programmatic navigation to detail view (e.g., after creation)
    /**
     * Handles successful assistant creation.
     * Navigates to the list view.
     * @param {{ assistantId: number }} detail
     */
    function handleAssistantCreated({ assistantId }) {
    if (typeof assistantId === 'number') {
      const newAssistantId = assistantId;
      console.log(`Assistant created with ID: ${newAssistantId}, navigating to list view.`);
      goto(`${base}/assistants`, { replaceState: true });
    } else {
      console.error('handleAssistantCreated received invalid details');
      detailError = 'Failed to navigate to new assistant. Event detail missing.'; 
      showList();
    }
  }

    /**
     * Handles successful assistant update.
     * Navigates back to the list view.
     * @param {{ assistantId: number }} detail
     */
    function handleAssistantUpdated({ assistantId }) {
    const updatedAssistantId = assistantId;
    console.log(`Assistant updated with ID: ${updatedAssistantId}, navigating back to list view.`);
    showList(); 
  }



    /**
     * Handles the delete request from list or detail view.
     * Checks if the assistant is published and opens the confirmation modal.
     * @param {object} detail - Details of the assistant to delete.
     * @param {number} detail.id
     * @param {string} detail.name
     * @param {boolean | null | undefined} detail.published
     */
    function handleDeleteRequest({ detail }) { 
        const { id, name, published } = detail;
        console.log(`Delete request received for ID: ${id}, Name: ${name}, Published: ${published}`);

        if (published) {
            showNotification('info', 'Cannot Delete Published Assistant', currentLocale ? $_('assistants.deleteErrorPublished') : 'Cannot delete a published assistant. Please unpublish it first.');
            return;
        }

        // Set state for the modal
        assistantToDeleteId = id;
        assistantToDeleteName = name;
        deleteError = ''; // Clear previous errors
        isDeleteModalOpen = true;
    }

    /**
     * Handles the confirmation of the delete action.
     */
    async function handleDeleteConfirm() {
        console.log('[Delete Modal] handleDeleteConfirm called');
        if (!assistantToDeleteId) {
            console.log('[Delete Modal] No assistantToDeleteId, aborting delete');
            return;
        }

        isDeletingAssistant = true;
        deleteError = '';

        try {
            console.log(`[Delete Modal] Attempting to delete assistant ID: ${assistantToDeleteId}`);
            await deleteAssistant(assistantToDeleteId);
            console.log(`[Delete Modal] Assistant ${assistantToDeleteId} deleted successfully.`);

            // Close modal and reset state
            isDeleteModalOpen = false;
            const deletedId = assistantToDeleteId;
            assistantToDeleteId = null;
            assistantToDeleteName = null;

            // Check if we were deleting the currently viewed assistant
            if (currentView === 'detail' && selectedAssistantData?.id === deletedId.toString()) {
                // If deleting from detail view, navigate back to list
                console.log('[Delete Modal] Deleted from detail view, navigating to list');
                showList(); 
            } else {
                // If deleting from list view, reload the current page of the list
                console.log('[Delete Modal] Deleted from list view, navigating to list');
                showList(); 
                // Alternatively: await loadPaginatedAssistants(currentPage, ITEMS_PER_PAGE); // requires currentPage and ITEMS_PER_PAGE from AssistantsList
            }

            // Optional: Show success message (e.g., toast notification)

        } catch (error) {
            console.error(`[Delete Modal] Error deleting assistant ${assistantToDeleteId}:`, error);
            deleteError = error instanceof Error ? error.message : $_('assistants.deleteModal.deleteError', { default: 'Failed to delete assistant.' });
            // Keep modal open to show error
        } finally {
            isDeletingAssistant = false;
            console.log('[Delete Modal] handleDeleteConfirm finished');
        }
    }

    /**
     * Extracts filename from Content-Disposition header.
     * @param {string | null} dispositionHeader
     * @returns {string} The filename or a default value.
     */
    function getFilenameFromDisposition(dispositionHeader) {
        if (!dispositionHeader) return 'assistant_export.json';
        const filenameMatch = dispositionHeader.match(/filename=["']?([^"';]+)["']?/);
        return filenameMatch?.[1] || 'assistant_export.json';
    }

    /**
     * Handles the export request from list or detail view.
     * Calls the backend export endpoint and triggers download.
     * @param {object} detail - Details of the assistant to export.
     * @param {number} detail.id
     */
    async function handleExportRequest({ detail }) {
        const { id } = detail;
        console.log(`Export request received for ID: ${id}`);

        if (isExporting) return; // Prevent concurrent exports

        exportingId = id;
        isExporting = true;
        let userToken = null;

        try {
            // Get token
            if (browser) {
                userToken = localStorage.getItem('userToken');
            }
            if (!userToken) {
                throw new Error('Authentication token not found.');
            }

            // Get base URL (handle potential issues getting config)
            let serverUrl = '';
            try {
                const config = getConfig();
                serverUrl = config?.api?.lambServer;
                if (!serverUrl) throw new Error(); // Trigger catch block
            } catch (configErr) {
                 console.error('Failed to get server URL from config for export');
                 throw new Error('Configuration error, cannot determine export URL.');
            }

            const exportUrl = `${serverUrl.replace(/\/$/, '')}/creator/assistant/export/${id}`;
            console.log(`Fetching export from: ${exportUrl}`);

            // Make authenticated request
            const response = await fetch(exportUrl, {
                headers: {
                    'Authorization': `Bearer ${userToken}`
                }
            });

            if (!response.ok) {
                let errorDetail = `Failed to export assistant ${id}`;
                try {
                  const errorData = await response.json();
                  errorDetail = errorData?.detail || `${errorDetail} (Status: ${response.status})`;
                } catch (e) {
                    errorDetail = `${errorDetail} (Status: ${response.status})`;
                }
                throw new Error(errorDetail);
            }

            // Get filename from header
            const disposition = response.headers.get('Content-Disposition');
            const filename = getFilenameFromDisposition(disposition);

            // Get data as blob
            const blob = await response.blob();

            // Create download link and trigger click
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            console.log(`Successfully triggered download for ${filename}`);

        } catch (error) {
            console.error('Error during assistant export:', error);
            showNotification('error', 'Export Failed', error instanceof Error ? error.message : 'Unknown error');
        } finally {
            isExporting = false;
            exportingId = null;
        }
    }

    /**
     * Handles toggling the publish status of the currently viewed assistant.
     */
    async function handlePublishToggle() {
        if (!selectedAssistantData || !selectedAssistantData.id) return;
        
        const assistantId = parseInt(selectedAssistantData.id, 10);
        const currentStatus = selectedAssistantData.published;
        const desiredStatus = !currentStatus;
        
        isPublishing = true;
        publishError = '';
        let userToken = null;

        try {
            if (browser) {
                userToken = localStorage.getItem('userToken');
            }
            if (!userToken) {
                throw new Error('Authentication token not found.');
            }
            
            console.log(`Attempting to set publish status for ${assistantId} to ${desiredStatus}`);
            const updatedAssistant = await setAssistantPublishStatus(assistantId, desiredStatus);

            // Update the local state with the full response from the API
            selectedAssistantData = {
                ...normalizeAssistantData(updatedAssistant),
                id: updatedAssistant.id?.toString?.() || updatedAssistant.id
            };
            console.log('Publish status updated successfully.');

            // Optional: Show success message (e.g., toast)

        } catch (error) {
            console.error('Error toggling publish status:', error);
            publishError = error instanceof Error ? error.message : 'Failed to update publish status.';
            showNotification('error', 'Error', publishError);
        } finally {
            isPublishing = false;
        }
    }

    /** Fetches accessible knowledge bases if needed for the detail view */
	async function fetchKnowledgeBasesForDetail() {
		if (loadingKnowledgeBases || kbFetchTriggered) return; // Don't refetch if loading or already triggered for this assistant

        // Fetch collection labels for every KB-based RAG processor.
        let ragProcessor = '';
        const callbackData = getAssistantMetadataObject(selectedAssistantData);
        ragProcessor = callbackData.rag_processor || '';

		if (!isKbBasedRag(ragProcessor)) {
			console.log('Skipping KB fetch for detail view (not KB-based RAG)');
            accessibleKnowledgeBases = []; // Clear if not needed
            knowledgeBaseError = '';
            kbFetchTriggered = true; // Mark as checked for this load
			return;
		}

		console.log('Fetching knowledge bases for detail view...');
		loadingKnowledgeBases = true;
		knowledgeBaseError = '';
		accessibleKnowledgeBases = []; // Clear previous list

		try {
			const kbs = await getKnowledgeBases();
			kbs.sort((a, b) => a.name.localeCompare(b.name)); 
			accessibleKnowledgeBases = kbs;
			console.log('Fetched KBs for detail view:', accessibleKnowledgeBases);
		} catch (err) {
			console.error('Error fetching knowledge bases for detail view:', err);
			knowledgeBaseError = err instanceof Error ? err.message : 'Failed to load knowledge bases';
		} finally {
			loadingKnowledgeBases = false;
            kbFetchTriggered = true; // Mark fetch as completed/attempted for this assistant load
		}
	}

    /** Fetches rubric markdown if needed for the detail view */
    async function fetchRubricForDetail() {
        if (loadingRubric || rubricFetchTriggered) return; // Don't refetch if loading or already triggered

        // Check if the currently displayed assistant uses rubric_rag
        let ragProcessor = '';
        let rubricId = '';
        const callbackData = getAssistantMetadataObject(selectedAssistantData);
        ragProcessor = callbackData.rag_processor || '';
        rubricId = callbackData.rubric_id || '';

        if (ragProcessor !== 'rubric_rag' || !rubricId) {
            console.log('Skipping rubric fetch for detail view (not rubric_rag or no rubric_id)');
            rubricMarkdown = ''; // Clear if not needed
            rubricError = '';
            rubricFetchTriggered = true; // Mark as checked for this load
            return;
        }

        console.log('Fetching rubric markdown for detail view...');
        loadingRubric = true;
        rubricError = '';
        rubricMarkdown = ''; // Clear previous content

        try {
            const markdown = await fetchRubricMarkdown(rubricId);
            rubricMarkdown = markdown;
            console.log('Fetched rubric markdown for detail view');
        } catch (err) {
            console.error('Error fetching rubric markdown for detail view:', err);
            rubricError = err instanceof Error ? err.message : 'Failed to load rubric';
        } finally {
            loadingRubric = false;
            rubricFetchTriggered = true; // Mark fetch as completed/attempted for this assistant load
        }
    }

    // --- Sharing Functions ---
    
    async function checkSharingPermission() {
        try {
            const response = await fetch(
                getLambApiUrl('/creator/lamb/assistant-sharing/check-permission'),
                {
                    headers: {
                        'Authorization': `Bearer ${userToken}`
                    }
                }
            );
            
            if (response.ok) {
                const data = await response.json();
                canShare = data.can_share || false;
            } else {
                canShare = false;
            }
        } catch (error) {
            console.error('Error checking sharing permission:', error);
            canShare = false;
        }
    }

    async function loadSharedUsers() {
        if (!selectedAssistantData) return;
        
        loadingShares = true;
        
        try {
            const response = await fetch(
                getLambApiUrl(`/creator/lamb/assistant-sharing/shares/${selectedAssistantData.id}`),
                {
                    headers: {
                        'Authorization': `Bearer ${userToken}`
                    }
                }
            );
            
            if (response.ok) {
                sharedUsers = await response.json();
            } else {
                sharedUsers = [];
            }
        } catch (error) {
            console.error('Error loading shared users:', error);
            sharedUsers = [];
        } finally {
            loadingShares = false;
        }
    }

    function handleSharingModalClose() {
        showSharingModal = false;
    }

    function handleSharingModalSaved() {
        // Reload shared users after successful save
        loadSharedUsers();
    }

    // Effect to trigger KB and Rubric fetch when detail view is shown and assistant data is available
    $effect(() => {
        // Only run in browser
        if (!browser) return; 

        const assistantIdStr = selectedAssistantData?.id?.toString(); // Current assistant ID as string
        const lastAttemptedIdStr = lastAttemptedId?.toString(); // Last attempted ID as string

        if (currentView === 'detail' && assistantIdStr) {
            // Fetch only if the ID matches the last attempted one AND fetch hasn't been triggered for this ID
            // This prevents fetching if selectedAssistantData updates but the ID is still the one we are working on.
            if (assistantIdStr === lastAttemptedIdStr && !kbFetchTriggered) {
                 console.log(`$effect triggering KB fetch for detail view (ID: ${assistantIdStr})`);
                 fetchKnowledgeBasesForDetail(); // This sets kbFetchTriggered = true
            }
            if (assistantIdStr === lastAttemptedIdStr && !rubricFetchTriggered) {
                 console.log(`$effect triggering Rubric fetch for detail view (ID: ${assistantIdStr})`);
                 fetchRubricForDetail(); // This sets rubricFetchTriggered = true
            }
        } 
        
        // Reset trigger ONLY if the relevant ID changes OR we navigate away from detail
        // Check if the view is no longer detail OR if the loaded assistant ID is different from the one we last tried to load details for.
        if (currentView !== 'detail' || (assistantIdStr && lastAttemptedIdStr && assistantIdStr !== lastAttemptedIdStr)) { 
             if (kbFetchTriggered) { // Only reset if it was previously triggered
                 console.log(`$effect resetting KB fetch trigger. CurrentView: ${currentView}, assistantIdStr: ${assistantIdStr}, lastAttemptedIdStr: ${lastAttemptedIdStr}`);
                 kbFetchTriggered = false;
                 accessibleKnowledgeBases = []; // Clear KBs
                 knowledgeBaseError = ''; // Clear any previous errors
             }
             if (rubricFetchTriggered) { // Reset rubric fetch trigger as well
                 console.log(`$effect resetting Rubric fetch trigger`);
                 rubricFetchTriggered = false;
                 rubricMarkdown = ''; // Clear rubric markdown
                 rubricError = ''; // Clear any previous errors
             }
        }
    });

    // Effect to check sharing permission and load shared users when detail view is shown
    $effect(() => {
        if (!browser) return;
        
        if (currentView === 'detail' && selectedAssistantData && userToken) {
            // Check permission once per assistant
            checkSharingPermission();
            
            // Load shared users if on share tab
            if (detailSubView === 'share') {
                loadSharedUsers();
            }
        }
    });


    // --- Presentation helpers ---
    /** @param {string} key @param {string} fallback @param {Record<string, any>} [values] */
    const t = (key, fallback, values) => (currentLocale ? $_(key, { default: fallback, values }) : fallback);
    /** The name the teacher gave it, without the owner prefix the backend adds. */
    let assistantName = $derived(selectedAssistantData?.name?.replace(/^\d+_/, '') || '');
    let config = $derived(selectedAssistantData ? getAssistantMetadataObject(selectedAssistantData) : {});
    let canSeeAnalysis = $derived(isOwner || $user.data?.role === 'admin');

    // Five tabs; the sub-views LAMB LEGATUS and old links address (aacTab=...) map onto them.
    /** @type {Record<string, string>} */
    const TAB_OF = { properties: 'overview', aac: 'overview', edit: 'configure', chat: 'test', tests: 'test', share: 'share', analytics: 'activity', analysis: 'activity' };
    let detailTab = $derived(TAB_OF[detailSubView] ?? 'overview');
    let detailTabs = $derived([
        { id: 'overview', label: t('assistants.detail.overviewTab', 'Overview') },
        ...(isOwner ? [{ id: 'configure', label: t('assistants.detail.configureTab', 'Configure') }] : []),
        { id: 'test', label: t('assistants.detail.testTab', 'Test') },
        ...(canShare && (isOwner || canManageSharing) ? [{ id: 'share', label: t('assistants.detail.shareTab', 'Share') }] : []),
        ...(canViewAnalytics || canSeeAnalysis ? [{ id: 'activity', label: t('assistants.detail.activityTab', 'Activity') }] : [])
    ]);
    /** @param {string} tab */
    function selectDetailTab(tab) {
        detailSubView = /** @type {any} */ ({ overview: 'properties', configure: 'edit', test: 'chat', share: 'share', activity: canViewAnalytics ? 'analytics' : 'analysis' }[tab] ?? 'properties');
    }
    let legatusSessions = $derived(aacTabs.filter((tab) => tab.assistantId === selectedAssistantData?.id));
    let moreActions = $derived([
        { id: 'export', label: t('common.export', 'Export'), disabled: isExporting },
        ...(canDelete ? [{ id: 'delete', label: t('common.delete', 'Delete'), danger: true, separatorBefore: true }] : [])
    ]);
    /** @param {string} action */
    function runMoreAction(action) {
        if (action === 'export') handleExportRequest({ detail: { id: selectedAssistantData.id } });
        else if (action === 'delete') handleDeleteRequest({ detail: { id: selectedAssistantData.id, name: selectedAssistantData.name, published: selectedAssistantData.published } });
    }
    const notSpecified = () => t('common.notSpecified', 'Not specified');
</script>

{#if selectedAssistantData && !loadingDetail && !detailError && currentView === 'detail' && !['tests', 'analytics', 'analysis', 'edit', 'chat'].includes(detailSubView)}
<span hidden data-aac-resource="assistant" data-aac-id={selectedAssistantData.id} data-aac-tab={detailSubView}></span>
{/if}

{#snippet fact(/** @type {string} */ label, /** @type {any} */ value)}
    <div class="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 py-1.5 text-sm">
        <dt class="text-muted">{label}</dt>
        <dd class="min-w-0 break-words text-ink">{value || notSpecified()}</dd>
    </div>
{/snippet}

<div class="mx-auto flex w-full max-w-6xl flex-col gap-5">
{#if currentView === 'list' || currentView === 'shared'}
    <PageHeader title={t('assistants.title', 'Learning Assistants')}>
        {#snippet actions()}
            {#if $user.owiUrl}
                <Button href={$user.owiUrl} target="_blank" rel="noopener noreferrer">{t('nav.openWebUI', 'OpenWebUI')}<Icon name="external" size={15} /></Button>
            {/if}
            <Button variant="primary" onclick={showCreateForm}><Icon name="plus" />{t('assistants.createAssistantTab', 'Create Assistant')}</Button>
        {/snippet}
    </PageHeader>
    <Tabs
        label={t('assistants.title', 'Learning Assistants')}
        tabs={[{ id: 'list', label: t('assistants.myAssistantsTab', 'My Assistants') }, { id: 'shared', label: t('assistants.sharedWithMeTab', 'Shared with Me') }]}
        value={currentView}
        onchange={(id) => (id === 'shared' ? showSharedAssistants() : showList())}
    />
    {#if currentView === 'list'}
        {#key $page.url.searchParams.get('aacRequest')}
        <AssistantsList on:delete={handleDeleteRequest} on:export={handleExportRequest} />
        {/key}
    {:else}
        <AssistantsList showShared={true} on:delete={handleDeleteRequest} on:export={handleExportRequest} />
    {/if}
{:else if currentView === 'create'}
    <PageHeader title={t('assistants.createAssistantTab', 'Create Assistant')} crumbs={[{ label: t('assistants.title', 'Learning Assistants'), href: `${base}/assistants` }]} />
    <!-- Pass null to indicate creation mode -->
    <AssistantForm assistant={null} onFormSuccess={handleAssistantCreated} />
{:else if currentView === 'detail'}
    <PageHeader
        title={assistantName || t('assistants.detailViewTab', 'Assistant Detail')}
        description={selectedAssistantData?.description || ''}
        crumbs={[{ label: t('assistants.title', 'Learning Assistants'), href: `${base}/assistants` }]}
    >
        {#snippet meta()}
            {#if selectedAssistantData}
                {#if selectedAssistantData.published}
                    <Badge tone="success" dot>{t('assistants.status.published', 'Published')}</Badge>
                {:else}
                    <Badge dot>{t('assistants.status.unpublished', 'Unpublished')}</Badge>
                {/if}
            {/if}
        {/snippet}
        {#snippet actions()}
            {#if selectedAssistantData}
                {#if isOwner}
                    <Button variant={selectedAssistantData.published ? 'secondary' : 'primary'} onclick={handlePublishToggle} disabled={isPublishing}>
                        {#if isPublishing}
                            <Spinner />{t('common.updating', 'Updating...')}
                        {:else if selectedAssistantData.published}
                            {t('common.unpublish', 'Unpublish')}
                        {:else}
                            {t('common.publish', 'Publish')}
                        {/if}
                    </Button>
                {/if}
                <Menu label={t('assistants.table.actions', 'Actions')} items={moreActions} onselect={runMoreAction} />
            {/if}
        {/snippet}
    </PageHeader>

    {#if loadingDetail}
        <p class="text-sm text-muted" role="status">{t('assistants.loadingDetail', 'Loading assistant details...')}</p>
    {:else if detailError}
        <Alert tone="danger" title={t('assistants.errorTitle', 'Error:')}>
            {detailError}
            {#snippet actions()}<Button size="sm" onclick={showList}>{t('common.backToList', 'Back to list')}</Button>{/snippet}
        </Alert>
    {:else if selectedAssistantData}
        {#if !isOwner && accessLevel === 'read_only'}
            <Alert tone="warn">{t('assistants.detail.readOnlyBanner', 'Read-only view — This assistant belongs to {owner}', { owner: selectedAssistantData?.owner || '' })}</Alert>
        {/if}

        <Tabs label={assistantName} tabs={detailTabs} value={detailTab} onchange={selectDetailTab} />

        {#if detailTab === 'overview'}
            {#key selectedAssistantData?.id}
            {#if legatusSessions.length}
                <div class="flex flex-wrap items-center gap-2">
                    {#each legatusSessions as session (session.id)}
                        <span class="inline-flex items-center rounded-lg bg-ai-soft text-sm font-semibold text-ai">
                            <button type="button" class="inline-flex cursor-pointer items-center gap-1.5 py-1 pr-1 pl-2.5 hover:underline" onclick={() => showSession(session.id)}>
                                <Icon name="spark" size={15} /><span class="max-w-48 truncate">{session.title}</span>
                            </button>
                            <button type="button" class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg hover:bg-ai/10" title="Close session" aria-label="Close session" onclick={() => closeTab(session.id)}>
                                <Icon name="close" size={14} />
                            </button>
                        </span>
                    {/each}
                </div>
            {/if}

            <div class="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                <div class="flex min-w-0 flex-col gap-5">
                    <Card title={$_('assistants.form.systemPrompt.label', { default: 'System Prompt' })}>
                        <p class="max-h-96 overflow-y-auto text-sm whitespace-pre-wrap text-ink select-text">{selectedAssistantData.system_prompt || notSpecified()}</p>
                    </Card>

                    <Card title={$_('assistants.form.promptTemplate.label', { default: 'Prompt Template' })}>
                        <p class="max-h-96 overflow-y-auto rounded-lg bg-canvas px-3 py-2 font-mono text-xs whitespace-pre-wrap text-ink select-text">{selectedAssistantData.prompt_template || notSpecified()}</p>
                    </Card>

                    {#if config.rag_processor === 'rubric_rag'}
                        <Card title={$_('assistants.form.rubric.selectedLabel', { default: 'Selected Rubric' })}>
                            {#if loadingRubric}
                                <p class="text-sm text-muted" role="status">{$_('assistants.form.rubric.loading', { default: 'Loading rubric...' })}</p>
                            {:else if rubricError}
                                <Alert tone="danger" title={$_('assistants.form.rubric.error', { default: 'Error loading rubric:' })}>{rubricError}</Alert>
                            {:else if rubricMarkdown}
                                <dl>
                                    {@render fact($_('assistants.form.rubric.id', { default: 'Rubric ID:' }), config.rubric_id || 'N/A')}
                                    {@render fact($_('assistants.form.rubric.format.label', { default: 'Format:' }), config.rubric_format || 'markdown')}
                                </dl>
                                <details open class="mt-2">
                                    <summary class="cursor-pointer text-sm font-semibold text-accent">{$_('assistants.form.rubric.viewRubric', { default: 'View Rubric Content' })}</summary>
                                    <pre class="mt-2 max-h-96 overflow-y-auto rounded-lg bg-canvas p-3 font-mono text-xs whitespace-pre-wrap text-ink">{rubricMarkdown}</pre>
                                </details>
                            {:else}
                                <p class="text-sm text-muted">{config.rubric_id || notSpecified()}</p>
                            {/if}
                        </Card>
                    {/if}
                </div>

                <div class="flex min-w-0 flex-col gap-5">
                    <Card title={t('assistants.detail.ltiTitle', 'LTI Publish Details')}>
                        {#if selectedAssistantData.published}
                            <div class="flex flex-col gap-3">
                                <p class="text-sm text-muted">{t('assistants.detail.ltiHelp', 'Create an External tool activity in your LMS and paste these values.')}</p>
                                <CopyField label={t('assistants.detail.ltiToolUrl', 'Tool URL')} value={`${lambServerUrl}/lamb/v1/lti_users/lti`} />
                                <CopyField label={t('assistants.detail.ltiConsumerKey', 'Consumer Key')} value={selectedAssistantData.oauth_consumer_name || t('common.notAvailable', 'N/A')} />
                                <CopyField label={t('assistants.detail.ltiAssistantName', 'Assistant Name')} value={selectedAssistantData.name} />
                                <CopyField label={t('assistants.detail.ltiModelId', 'Model ID')} value={String(selectedAssistantData.id)} />
                                <p class="text-sm text-muted"><span class="font-semibold text-ink">{t('assistants.detail.ltiSecret', 'Secret')}:</span> {t('assistants.detail.ltiSecretHint', 'Ask your administrator for the secret.')}</p>
                            </div>
                        {:else}
                            <p class="text-sm text-muted">{t('assistants.detail.notPublishedHint', 'Students cannot reach this assistant until you publish it.')}</p>
                        {/if}
                    </Card>

                    <Card title={t('assistants.detail.configuration', 'Configuration')}>
                        <dl>
                            {@render fact(t('assistants.form.llm.label', 'Language Model (LLM)'), config.llm)}
                            {@render fact(t('assistants.form.vision.label', 'Vision Capability'), config.capabilities?.vision ? t('assistants.form.vision.enabled', 'Enabled') : t('assistants.form.vision.disabled', 'Disabled'))}
                            {@render fact('Image Generation', config.capabilities?.image_generation ? t('assistants.form.vision.enabled', 'Enabled') : t('assistants.form.vision.disabled', 'Disabled'))}
                            {#if isKbBasedRag(config.rag_processor)}
                                <div class="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 py-1.5 text-sm">
                                    <dt class="text-muted">{$_('assistants.form.knowledgeBases.label', { default: 'Knowledge Bases' })}</dt>
                                    <dd class="flex min-w-0 flex-wrap gap-1.5">
                                        {#if loadingKnowledgeBases}
                                            <span class="text-muted">{$_('assistants.form.knowledgeBases.loading', { default: 'Loading...' })}</span>
                                        {:else if knowledgeBaseError}
                                            <span class="text-danger">{$_('assistants.form.knowledgeBases.error', { default: 'Error loading KBs' })}</span>
                                        {:else if selectedAssistantData.RAG_collections}
                                            {#each selectedAssistantData.RAG_collections.split(',') as kbId}
                                                {@const kb = accessibleKnowledgeBases.find(k => k.id === kbId)}
                                                <Badge>{kb ? kb.name : `${kbId} (Not Found)`}</Badge>
                                            {/each}
                                        {:else}
                                            <span class="text-muted">{$_('common.none', { default: 'None' })}</span>
                                        {/if}
                                    </dd>
                                </div>
                            {/if}
                            {#if config.rag_processor === 'single_file_rag'}
                                {@render fact($_('assistants.form.singleFile.selectedLabel', { default: 'Selected File' }), config.file_path)}
                            {/if}
                        </dl>
                        <details class="mt-2 border-t border-line pt-3">
                            <summary class="cursor-pointer text-sm font-semibold text-muted">{t('assistants.detail.advanced', 'Advanced')}</summary>
                            <dl class="mt-2">
                                {@render fact(t('assistants.form.connector.label', 'Connector'), config.connector)}
                                {@render fact(t('assistants.form.promptProcessor.label', 'Prompt Processor'), config.prompt_processor)}
                                {@render fact(t('assistants.form.ragProcessor.label', 'RAG Processor'), config.rag_processor?.replace(/_/g, ' ').replace(/\b\w/g, (/** @type {string} */ l) => l.toUpperCase()))}
                                {#if config.rag_processor && !['no_rag', 'single_file_rag', 'rubric_rag'].includes(config.rag_processor)}
                                    {@render fact($_('assistants.form.ragTopK.label', { default: 'RAG Top K' }), String(selectedAssistantData.RAG_Top_k ?? 3))}
                                {/if}
                            </dl>
                        </details>
                    </Card>

                    <p class="px-1 text-xs text-muted tabular-nums">
                        {t('assistants.detail.created', 'Created:')} {formatDateForTable(selectedAssistantData.created_at)} · {t('assistants.detail.updated', 'Updated:')} {formatDateForTable(selectedAssistantData.updated_at)} · ID {selectedAssistantData.id}
                    </p>
                </div>
            </div>
            {/key}
        {:else if detailTab === 'configure'}
            <AssistantForm
                assistant={selectedAssistantData}
                onFormSuccess={() => {
                    // Refresh the assistant data after successful update with forceRefresh
                    fetchAssistantDetail(selectedAssistantData.id, true);
                    detailSubView = 'properties';
                }}
                onCancel={() => {
                    detailSubView = 'properties';
                }}
            />
        {:else if detailTab === 'test'}
            {#if isOwner}
                <Segmented
                    label={t('assistants.detail.testTab', 'Test')}
                    options={[{ id: 'chat', label: t('assistants.detail.chatTab', 'Chat') }, { id: 'tests', label: t('assistants.detail.testCasesTab', 'Test cases') }]}
                    value={detailSubView}
                    onchange={(id) => (detailSubView = /** @type {any} */ (id))}
                    class="self-start"
                />
            {/if}
            {#if detailSubView === 'tests'}
                {#key selectedAssistantData.id + ':' + $page.url.searchParams.get('aacRequest')}
                <AssistantTests assistantId={selectedAssistantData.id} onLaunchSkill={(skill) => launchAacSkill(skill)} />
                {/key}
            {:else if configError}
                <Alert tone="danger" title={t('assistants.detail.configErrorTitle', 'Configuration Error:')}>{configError} - {t('assistants.chatDisabled', 'Chat functionality is disabled.')}</Alert>
            {:else if userToken}
                <span hidden data-aac-resource="assistant" data-aac-id={selectedAssistantData.id} data-aac-tab="chat"></span>
                <Card padded={false} class="overflow-hidden">
                    <ChatInterface userToken={userToken} assistantId={selectedAssistantData.id} initialModel={selectedAssistantData.llm} />
                </Card>
            {:else}
                <p class="text-sm text-muted" role="status">{t('assistants.chatLoadingConfig', 'Loading chat configuration...')}</p>
            {/if}
        {:else if detailTab === 'share'}
            <Card title={t('assistants.sharing.title', 'Shared Users')} padded={false} class="max-w-3xl">
                {#snippet aside()}
                    <Button onclick={() => showSharingModal = true}>{t('assistants.sharing.manageButton', 'Manage Shared Users')}</Button>
                {/snippet}
                <p class="px-5 pb-3 text-sm text-muted">{t('assistants.sharing.description', 'Manage who has access to this assistant')}</p>
                {#if loadingShares}
                    <p class="border-t border-line px-5 py-4 text-sm text-muted" role="status">Loading shared users...</p>
                {:else if sharedUsers.length === 0}
                    <p class="border-t border-line px-5 py-4 text-sm text-muted">{t('assistants.sharing.noShares', 'This assistant is not shared with anyone yet.')}</p>
                {:else}
                    <ul class="border-t border-line">
                        {#each sharedUsers as share (share.user_id)}
                            <li class="flex items-center justify-between gap-4 border-b border-line px-5 py-3 last:border-b-0">
                                <div class="min-w-0">
                                    <div class="truncate text-sm font-semibold text-ink">{share.user_name}</div>
                                    <div class="truncate text-sm text-muted">{share.user_email}</div>
                                </div>
                                <div class="shrink-0 text-xs text-muted">Shared by {share.shared_by_name}</div>
                            </li>
                        {/each}
                    </ul>
                {/if}
            </Card>
            {#if showSharingModal}
                <AssistantSharingModal
                    assistant={selectedAssistantData}
                    token={userToken}
                    onClose={handleSharingModalClose}
                    onSaved={handleSharingModalSaved}
                />
            {/if}
        {:else if detailTab === 'activity'}
            {#if canViewAnalytics && canSeeAnalysis}
                <Segmented
                    label={t('assistants.detail.activityTab', 'Activity')}
                    options={[{ id: 'analytics', label: t('assistants.detail.conversationsTab', 'Conversations') }, { id: 'analysis', label: t('assistants.detail.analysisTab', 'Activity analysis') }]}
                    value={detailSubView}
                    onchange={(id) => (detailSubView = /** @type {any} */ (id))}
                    class="self-start"
                />
            {/if}
            {#if detailSubView === 'analysis'}
                <div data-aac-resource="assistant" data-aac-id={selectedAssistantData.id} data-aac-tab="analysis">
                    {#key selectedAssistantData.id}<ActivityAnalysis assistantId={selectedAssistantData.id} reportId={$page.url.searchParams.get('analysisReport') || ''} />{/key}
                </div>
            {:else}
                {#key selectedAssistantData.id + ':' + $page.url.searchParams.get('aacRequest')}
                <ChatAnalytics assistant={selectedAssistantData} />
                {/key}
            {/if}
        {/if}
    {/if}
{/if}
</div>

<!-- Delete Confirmation Modal -->
<ConfirmationModal
    bind:isOpen={isDeleteModalOpen}
    bind:isLoading={isDeletingAssistant}
    title={currentLocale ? $_('assistants.deleteModal.title', { default: 'Delete Assistant' }) : 'Delete Assistant'}
    message={currentLocale ? $_('assistants.deleteModal.confirmation', { values: { name: assistantToDeleteName || '' }, default: `Are you sure you want to delete the assistant "${assistantToDeleteName}"? This action cannot be undone.` }) : `Are you sure you want to delete the assistant "${assistantToDeleteName}"? This action cannot be undone.`}
    confirmText={currentLocale ? $_('assistants.deleteModal.confirmButton', { default: 'Delete' }) : 'Delete'}
    variant="danger"
    onconfirm={handleDeleteConfirm}
    oncancel={() => {
        isDeleteModalOpen = false;
        assistantToDeleteId = null;
        assistantToDeleteName = null;
        deleteError = ''; // Clear errors on close
    }}
/>

<!-- Notification Modal (replaces browser alert() dialogs) -->
<NotificationModal
    bind:isOpen={notification.isOpen}
    title={notification.title}
    message={notification.message}
    variant={notification.variant}
    onclose={() => { notification.isOpen = false; }}
/>

