<script>
    import { writable } from 'svelte/store';
    import { onMount, onDestroy } from 'svelte';
    import { marked } from 'marked';
    import { renderMarkdownWithMath } from '$lib/utils/renderMarkdown.js';
    import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
    import { apiFetch } from '$lib/services/apiClient';
    import { Button, Icon, Spinner } from '$lib/ui';

    // Track mount status so async fetches that resolve after the user
    // navigates away don't write state to a destroyed component, and so
    // the streaming completion can be aborted on unmount. (#353, H1 + H4)
    let isMounted = true;
    /** @type {AbortController|null} */
    let streamAbort = null;
    onDestroy(() => {
        isMounted = false;
        streamAbort?.abort();
        streamAbort = null;
    });

    /**
     * Treat a "Session expired" error from apiFetch as a no-op for UI
     * purposes — the wrapper is already redirecting to login, so painting
     * a duplicate banner adds noise.
     * @param {unknown} err
     * @returns {boolean}
     */
    function isSessionExpired(err) {
        return err instanceof Error && err.message.startsWith('Session expired');
    }

    // Configure marked to preserve line breaks (converts \n to <br>)
    marked.setOptions({
        breaks: true,      // Convert single newlines to <br>
        gfm: true          // GitHub Flavored Markdown (tables, strikethrough, etc.)
    });

    // Action to focus element on mount (avoids a11y autofocus warning)
    /** @param {HTMLElement} node */
    function focusOnMount(node) {
        node.focus();
    }

    /**
     * @typedef {Object} Message
     * @property {string} id - Unique ID for the message
     * @property {('user'|'assistant')} role - Role of the message sender
     * @property {string} content - Content of the message
     * @property {any[]} [images] - Generated images, when the assistant returns them
     */

    /**
     * @typedef {Object} ChatSummary
     * @property {string} id - Chat UUID
     * @property {string} title - Chat title
     * @property {number} message_count - Number of messages
     * @property {number} created_at - Unix timestamp
     * @property {number} updated_at - Unix timestamp
     */

    /**
     * @typedef {Object} ChatInterfaceProps
     * @property {string} apiUrl - Base URL for the creator interface API.
     * @property {string} userToken - User authentication token.
     * @property {string | null} [initialModel] - Optional initial model to select.
     * @property {string} assistantId - Assistant ID to chat with (required).
     */
    
    // --- Component Props (using Svelte 5 runes) ---
    let { 
        apiUrl = '',            // Base URL for creator interface
        userToken = '',         // User authentication token (replaces apiKey)
        initialModel = null,
        assistantId = null      // Required for new proxy endpoint
    } = $props();

    // --- Component State (using Svelte 5 runes) ---
    let messages = $state(/** @type {Message[]} */([]));
    let input = $state('');
    let isLoading = $state(false);
    let models = $state(/** @type {string[]} */([]));
    let selectedModel = $state(initialModel ?? 'gpt-3.5-turbo');
    let isLoadingModels = $state(false);
    let renderMarkdown = $state(true);
    let modelsError = $state(/** @type {string|null} */ (null));
    let isStreaming = $state(false);
    let chatContainer = $state(/** @type {HTMLElement | null} */(null));

    // --- Chat History State ---
    let chatList = $state(/** @type {ChatSummary[]} */([]));
    let currentChatId = $state(/** @type {string|null} */(null));
    let currentChatTitle = $state('New Chat');
    let isLoadingChats = $state(false);
    let isEditingTitle = $state(false);
    let editTitleInput = $state('');
    let showSidebar = $state(true);
    
    // --- Delete Chat Modal State ---
    let showDeleteChatModal = $state(false);
    /** @type {string|null} */
    let chatToDeleteId = $state(null);
    let isDeletingChat = $state(false);

    // --- Helper Functions ---
    /**
     * Log message with timestamp
     * @param {string} message - Message to log
     */
    function logWithTime(message) {
        const timestamp = new Date().toISOString().split('T')[1].replace('Z', '');
        console.log(`[${timestamp}] CHAT: ${message}`);
    }

    /**
     * Format timestamp for display
     * @param {number} timestamp - Unix timestamp
     * @returns {string} Formatted date string
     */
    function formatTimestamp(timestamp) {
        const date = new Date(timestamp * 1000);
        const now = new Date();
        const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
        
        if (diffDays === 0) {
            return 'Today';
        } else if (diffDays === 1) {
            return 'Yesterday';
        } else if (diffDays < 7) {
            return date.toLocaleDateString('en-US', { weekday: 'long' });
        } else {
            return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        }
    }

    /**
     * Group chats by date for sidebar display
     * @param {ChatSummary[]} chats
     * @returns {Map<string, ChatSummary[]>}
     */
    function groupChatsByDate(chats) {
        const groups = new Map();
        for (const chat of chats) {
            const dateKey = formatTimestamp(chat.updated_at);
            if (!groups.has(dateKey)) {
                groups.set(dateKey, []);
            }
            groups.get(dateKey).push(chat);
        }
        return groups;
    }

    // --- Chat List API Calls ---
    
    /**
     * Fetch chat list for current assistant
     */
    async function fetchChatList() {
        if (!assistantId) return;

        isLoadingChats = true;
        logWithTime(`Fetching chat list for assistant ${assistantId}`);

        try {
            const response = await apiFetch(`/chats?assistant_id=${assistantId}&per_page=50`);

            if (!isMounted) return;
            if (!response.ok) {
                throw new Error(`Failed to fetch chats: ${response.status}`);
            }

            const data = await response.json();
            if (!isMounted) return;
            chatList = data.chats || [];
            logWithTime(`Loaded ${chatList.length} chats`);

        } catch (error) {
            if (!isMounted) return;
            if (isSessionExpired(error)) return;
            console.error('Error fetching chat list:', error);
            chatList = [];
        } finally {
            if (isMounted) isLoadingChats = false;
        }
    }

    /**
     * Load a specific chat by ID
     * @param {string} chatId
     */
    async function loadChat(chatId) {
        logWithTime(`Loading chat ${chatId}`);
        isLoading = true;

        try {
            const response = await apiFetch(`/chats/${chatId}`);

            if (!isMounted) return;
            if (!response.ok) {
                throw new Error(`Failed to load chat: ${response.status}`);
            }

            const data = await response.json();
            if (!isMounted) return;

            // Convert messages from response to our format
            messages = (data.messages || []).map((msg, idx) => ({
                id: msg.id || `msg-${idx}`,
                role: msg.role,
                content: msg.content
            }));

            currentChatId = data.id;
            currentChatTitle = data.title;

            logWithTime(`Loaded chat with ${messages.length} messages`);

        } catch (error) {
            if (!isMounted) return;
            if (isSessionExpired(error)) return;
            console.error('Error loading chat:', error);
        } finally {
            if (isMounted) isLoading = false;
        }
    }

    /**
     * Start a new chat session
     */
    function startNewChat() {
        logWithTime('Starting new chat');
        messages = [];
        currentChatId = null;
        currentChatTitle = 'New Chat';
        isEditingTitle = false;
    }

    /**
     * Update chat title
     */
    async function updateChatTitle() {
        if (!currentChatId || !editTitleInput.trim()) {
            isEditingTitle = false;
            return;
        }
        
        const newTitle = editTitleInput.trim();
        logWithTime(`Updating chat title to: ${newTitle}`);
        
        try {
            const response = await apiFetch(`/chats/${currentChatId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title: newTitle })
            });

            if (!isMounted) return;
            if (response.ok) {
                currentChatTitle = newTitle;
                // Update in chat list
                chatList = chatList.map(c =>
                    c.id === currentChatId ? { ...c, title: newTitle } : c
                );
                logWithTime('Title updated successfully');
            }
        } catch (error) {
            if (!isMounted) return;
            if (isSessionExpired(error)) return;
            console.error('Error updating title:', error);
        } finally {
            if (isMounted) isEditingTitle = false;
        }
    }

    /**
     * Open delete chat confirmation modal
     * @param {string} chatId
     */
    function deleteChat(chatId) {
        chatToDeleteId = chatId;
        showDeleteChatModal = true;
    }
    
    /**
     * Confirm chat deletion
     */
    async function confirmDeleteChat() {
        if (!chatToDeleteId || isDeletingChat) return;
        isDeletingChat = true;
        
        const deletingChatId = chatToDeleteId;
        logWithTime(`Deleting chat ${deletingChatId}`);
        
        try {
            const response = await apiFetch(`/chats/${deletingChatId}`, {
                method: 'DELETE'
            });

            if (!isMounted) return;
            if (response.ok) {
                chatList = chatList.filter(c => c.id !== deletingChatId);
                if (currentChatId === deletingChatId) {
                    startNewChat();
                }
                logWithTime('Chat deleted');
                showDeleteChatModal = false;
                chatToDeleteId = null;
            }
        } catch (error) {
            if (!isMounted) return;
            if (isSessionExpired(error)) return;
            console.error('Error deleting chat:', error);
        } finally {
            if (isMounted) isDeletingChat = false;
        }
    }
    
    /**
     * Cancel delete chat modal
     */
    function cancelDeleteChat() {
        if (isDeletingChat) return;
        showDeleteChatModal = false;
        chatToDeleteId = null;
    }

    // --- API Calls ---
    /** Fetches available models */
    async function fetchModels() {
        isLoadingModels = true;
        modelsError = null;
        logWithTime('Fetching models from /creator/models');  // apiFetch prepends /creator
        try {
            const response = await apiFetch('/models', { method: 'GET' });
            if (!isMounted) return;
            if (!response.ok) throw new Error(`Failed to fetch models: ${response.status}`);
            const data = await response.json();
            if (!isMounted) return;
            if (data.data && Array.isArray(data.data)) {
                const modelIds = data.data
                    .map(/** @param {{ id: string }} model */ (model) => model.id)
                    .sort();
                models = modelIds;
                logWithTime(`Models loaded: ${modelIds.join(', ')}`);
                if (modelIds.length > 0 && (!selectedModel || !modelIds.includes(selectedModel))) {
                    if (initialModel && modelIds.includes(initialModel)) {
                        selectedModel = initialModel;
                    } else {
                        const gptModels = modelIds.filter(/** @param {string} id */ (id) => id.includes('gpt'));
                        selectedModel = gptModels.length > 0 ? gptModels[0] : modelIds[0];
                    }
                    logWithTime(`Selected model set to: ${selectedModel}`);
                }
            } else {
                throw new Error('Invalid model data format');
            }
        } catch (/** @type {unknown} */ error) {
            if (!isMounted) return;
            if (isSessionExpired(error)) return;
            const errorMessage = error instanceof Error ? error.message : 'Failed to load models';
            modelsError = errorMessage;
            console.error('Error fetching models:', error);
            models = ['gpt-3.5-turbo', 'gpt-4'];
            if (!selectedModel || !models.includes(selectedModel)) {
                selectedModel = models[0];
            }
            logWithTime(`Using fallback models due to error. Selected: ${selectedModel}`);
        } finally {
            if (isMounted) isLoadingModels = false;
        }
    }

    /**
     * Sends messages to the chat API and handles streaming response.
     */
    async function handleSubmit() {
        if (!input.trim() || isLoading) return;

        logWithTime(`Submitting message with model: ${selectedModel}`);
        isLoading = true;
        isStreaming = true;

        // Cancel any previous in-flight stream so navigation away or rapid
        // resends don't leave the previous fetch + reader running. (#353, H1)
        streamAbort?.abort();
        streamAbort = new AbortController();
        const signal = streamAbort.signal;

        /** @type {Message} */
        const newUserMessage = { id: Date.now().toString(), role: 'user', content: input };
        messages = [...messages, newUserMessage];

        // Prepare payload with chat_id for persistence
        const payload = {
            model: assistantId ? `lamb_assistant.${assistantId}` : selectedModel,
            messages: messages.map(({ role, content }) => ({ role, content })),
            stream: true,
            chat_id: currentChatId,  // Include chat_id for persistence
            persist_chat: true
        };

        logWithTime(`Using model: ${payload.model}, chat_id: ${currentChatId || 'new'}`);

        const userInput = input;
        input = '';

        const assistantMessageId = (Date.now() + 1).toString();
        messages = [...messages, { id: assistantMessageId, role: 'assistant', content: '' }];

        let currentAssistantContent = '';

        try {
            if (!assistantId) {
                throw new Error('Assistant ID is required for chat');
            }

            const endpoint = `/assistant/${assistantId}/chat/completions`;
            logWithTime(`Sending request to ${endpoint}`);
            const response = await apiFetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                signal,
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`API Error: ${response.status} - ${errorText}`);
            }

            // Get chat_id from response header (for new chats)
            const responseChatId = response.headers.get('X-Chat-Id');
            if (responseChatId && !currentChatId) {
                currentChatId = responseChatId;
                logWithTime(`New chat created with ID: ${currentChatId}`);
                // Refresh chat list to show new chat
                fetchChatList();
            }

            if (!response.body) {
                throw new Error('Response body is null');
            }

            const contentType = response.headers.get('content-type');
            const isStreamingResponse = contentType && contentType.includes('text/event-stream');

            if (isStreamingResponse) {
                const reader = response.body.getReader();
                const decoder = new TextDecoder();
                let buffer = '';
                logWithTime('Starting stream processing');

                while (true) {
                    if (signal.aborted) {
                        try { await reader.cancel(); } catch (_) { /* noop */ }
                        return;
                    }
                    const { done, value } = await reader.read();
                    if (done) {
                        logWithTime('Stream finished.');
                        break;
                    }

                    buffer += decoder.decode(value, { stream: true });
                    const lines = buffer.split('\n');
                    buffer = lines.pop() || '';

                    for (const line of lines) {
                        if (line.trim() === '' || !line.startsWith('data: ')) continue;

                        const jsonData = line.substring(5).trim();
                        if (jsonData === '[DONE]') {
                            logWithTime('Received [DONE] signal');
                            continue;
                        }

                        try {
                            const parsedData = JSON.parse(jsonData);
                            if (parsedData.choices && parsedData.choices[0] && parsedData.choices[0].delta) {
                                const deltaContent = parsedData.choices[0].delta.content;
                                if (deltaContent) {
                                    currentAssistantContent += deltaContent;
                                    messages = messages.map(msg =>
                                        msg.id === assistantMessageId
                                        ? { ...msg, content: currentAssistantContent }
                                        : msg
                                    );
                                }
                            }
                            // Check for chat_id in response
                            if (parsedData.chat_id && !currentChatId) {
                                currentChatId = parsedData.chat_id;
                                logWithTime(`Chat ID from stream: ${currentChatId}`);
                            }
                        } catch (e) {
                            // Ignore parse errors for incomplete chunks
                        }
                    }
                }
                messages = messages.map(msg =>
                    msg.id === assistantMessageId
                    ? { ...msg, content: currentAssistantContent }
                    : msg
                );
            } else {
                logWithTime('Processing direct JSON response');
                const responseData = await response.json();
                
                // Get chat_id from response body
                if (responseData.chat_id && !currentChatId) {
                    currentChatId = responseData.chat_id;
                    logWithTime(`Chat ID from response: ${currentChatId}`);
                    fetchChatList();
                }

                if (responseData.object === 'image_generation' && responseData.images) {
                    messages = messages.map(msg =>
                        msg.id === assistantMessageId
                        ? { ...msg, images: responseData.images, content: responseData.images.length > 0 ? `Generated ${responseData.images.length} image(s)` : 'No images generated' }
                        : msg
                    );
                } else {
                    const content = responseData.choices?.[0]?.message?.content || JSON.stringify(responseData, null, 2);
                    messages = messages.map(msg =>
                        msg.id === assistantMessageId
                        ? { ...msg, content: content }
                        : msg
                    );
                }
            }

            // Update chat title if this was the first message
            if (messages.length === 2 && currentChatTitle === 'New Chat') {
                // Auto-generate title from first message
                const truncated = userInput.length > 35 
                    ? userInput.substring(0, 35) + '...' 
                    : userInput;
                currentChatTitle = truncated;
            }

            // Refresh chat list to update message counts
            fetchChatList();

        } catch (/** @type {any} */ error) {
            // AbortError on unmount or rapid-resend is expected; do not paint
            // an error message on the (possibly already-replaced) assistant slot.
            if (error?.name === 'AbortError') return;
            // Session-expired errors from apiFetch are already redirecting.
            if (isSessionExpired(error)) return;
            logWithTime(`Error during chat submission: ${error.message}`);
            console.error('Chat error:', error);
            if (isMounted) {
                messages = messages.map(msg =>
                    msg.id === assistantMessageId
                    ? { ...msg, content: `Error: ${error.message}` }
                    : msg
                );
            }
        } finally {
            if (isMounted) {
                isLoading = false;
                isStreaming = false;
            }
            logWithTime('Chat submission finished.');
        }
    }

    /** Download generated image */
    function downloadImage(image, messageId) {
        const link = document.createElement('a');
        link.href = `data:${image.mime_type};base64,${image.image_base64}`;
        link.download = `generated_image_${messageId}_${image.index + 1}.${image.mime_type.split('/')[1]}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }

    // --- Lifecycle & Effects ---
    onMount(() => {
        logWithTime("ChatInterface mounted.");
        // fetchModels and fetchChatList are mounted-aware via the isMounted
        // flag at the top of the script; no extra guard needed here. (#353, H4)
        fetchModels();
        fetchChatList();
    });

    // Auto-scroll effect
    $effect(() => {
        if (messages && chatContainer) {
            Promise.resolve().then(() => {
                if (chatContainer) {
                    chatContainer.scrollTop = chatContainer.scrollHeight;
                }
            });
        }
    });

    // Derived state for grouped chats
    let groupedChats = $derived(groupChatsByDate(chatList));

</script>

<div class="flex h-[calc(100vh-14rem)] min-h-[26rem] flex-col sm:flex-row">
    {#if showSidebar}
    <aside class="flex max-h-48 w-full shrink-0 flex-col border-b border-line bg-canvas sm:max-h-none sm:w-60 sm:border-r sm:border-b-0" aria-label="Chat History">
        <div class="flex items-center justify-between gap-2 px-3 py-2">
            <span class="text-xs font-semibold text-muted">Chat History</span>
            <div class="flex items-center gap-1">
                <Button size="sm" onclick={() => startNewChat()} title="Start new chat"><Icon name="plus" size={14} />New</Button>
                <Button variant="ghost" size="sm" iconOnly onclick={() => showSidebar = false} title="Hide" aria-label="Hide chat history"><Icon name="chevronLeft" size={15} /></Button>
            </div>
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {#if isLoadingChats}
                <p class="flex items-center gap-2 px-1 py-3 text-sm text-muted" role="status"><Spinner />Loading...</p>
            {:else if chatList.length === 0}
                <p class="px-1 py-3 text-sm text-muted">No chats yet</p>
            {:else}
                {#each [...groupedChats] as [dateGroup, chats]}
                    <div class="px-1 pt-2 pb-1 text-xs font-medium text-muted">{dateGroup}</div>
                    <ul>
                        {#each chats as chat (chat.id)}
                            <li class="flex items-center rounded-md {currentChatId === chat.id ? 'bg-sunken font-semibold text-ink' : 'text-ink hover:bg-sunken'}">
                                <button
                                    type="button"
                                    class="min-w-0 flex-1 cursor-pointer truncate rounded-md px-2 py-1.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-accent {currentChatId === chat.id ? 'font-semibold' : ''}"
                                    aria-current={currentChatId === chat.id ? 'true' : undefined}
                                    onclick={() => loadChat(chat.id)}
                                >{chat.title}</button>
                                <button
                                    type="button"
                                    onclick={() => deleteChat(chat.id)}
                                    class="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted hover:text-danger focus-visible:outline-2 focus-visible:outline-accent"
                                    title="Delete chat"
                                    aria-label="Delete chat"
                                ><Icon name="trash" size={14} /></button>
                            </li>
                        {/each}
                    </ul>
                {/each}
            {/if}
        </div>
    </aside>
    {/if}

    <div class="flex min-h-0 min-w-0 flex-1 flex-col">
        <div class="flex items-center gap-2 border-b border-line px-3 py-2">
            {#if !showSidebar}
                <Button variant="ghost" size="sm" iconOnly onclick={() => showSidebar = true} title="Show chat history" aria-label="Show chat history"><Icon name="menu" size={16} /></Button>
            {/if}
            <div class="min-w-0 flex-1">
                {#if isEditingTitle}
                    <input
                        type="text"
                        aria-label="Chat title"
                        bind:value={editTitleInput}
                        onblur={() => updateChatTitle()}
                        onkeydown={(/** @type {KeyboardEvent} */ e) => { if (e.key === 'Enter') updateChatTitle(); if (e.key === 'Escape') isEditingTitle = false; }}
                        class="block w-full rounded-lg border border-line bg-surface px-2 py-1 text-sm font-semibold text-ink focus:border-accent focus:ring-1 focus:ring-accent"
                        use:focusOnMount
                    />
                {:else}
                    <button
                        type="button"
                        onclick={() => { if (currentChatId) { editTitleInput = currentChatTitle; isEditingTitle = true; } }}
                        class="block w-full truncate rounded-md text-left text-sm font-bold text-ink focus-visible:outline-2 focus-visible:outline-accent enabled:cursor-pointer enabled:hover:text-accent"
                        title={currentChatId ? "Click to edit title" : "Start chatting to create a new chat"}
                        disabled={!currentChatId}
                    >
                        {currentChatTitle}
                    </button>
                {/if}
            </div>
            <label class="flex shrink-0 cursor-pointer items-center gap-2 text-xs text-muted">
                <input type="checkbox" bind:checked={renderMarkdown} class="rounded border-line text-accent focus:ring-accent" />
                <span class="hidden sm:inline">Render as markdown</span>
                <span class="sm:hidden">Markdown</span>
            </label>
        </div>

        <div bind:this={chatContainer} class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
            {#if messages.length === 0}
                <div class="m-auto flex flex-col items-center gap-2 text-muted">
                    <Icon name="chat" size={32} />
                    <p class="text-sm">Start a conversation</p>
                </div>
            {:else}
                {#each messages as message (message.id)}
                    <div class="flex {message.role === 'user' ? 'justify-end' : 'justify-start'}">
                        <div class="max-w-[85%] min-w-0 rounded-xl px-3.5 py-2 text-sm break-words lg:max-w-2xl {message.role === 'user' ? 'bg-primary text-primary-ink' : 'bg-sunken text-ink'}">
                            {#if message.role === 'assistant' && isStreaming && message.id === messages[messages.length - 1].id}
                                <span class="whitespace-pre-wrap {message.content ? '' : 'text-muted'}">{message.content || 'Thinking...'}</span>
                            {:else if message.images && message.images.length > 0}
                                <div class="flex flex-col gap-2">
                                    {#each message.images as image (image.index)}
                                        {@const src = `data:${image.mime_type};base64,${image.image_base64}`}
                                        <div class="max-w-sm overflow-hidden rounded-lg border border-line bg-surface">
                                            <button
                                                type="button"
                                                onclick={() => window.open(src, '_blank')}
                                                class="block w-full cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                                                aria-label="View generated image in full size"
                                                title="Click to view full size"
                                            >
                                                <img {src} alt="AI-generated artwork" class="h-auto max-h-96 w-full object-contain" />
                                            </button>
                                            <div class="flex items-center justify-between gap-2 border-t border-line px-2.5 py-1.5 text-xs text-muted">
                                                <span class="tabular-nums">{image.width} × {image.height}</span>
                                                <button type="button" class="cursor-pointer font-semibold text-accent hover:underline" onclick={() => downloadImage(image, message.id)}>Download</button>
                                            </div>
                                        </div>
                                    {/each}
                                </div>
                            {:else if renderMarkdown}
                                <div class="prose prose-sm max-w-none {message.role === 'user' ? 'prose-invert' : ''}">{@html renderMarkdownWithMath(message.content)}</div>
                            {:else}
                                <p class="whitespace-pre-wrap">{message.content}</p>
                            {/if}
                        </div>
                    </div>
                {/each}
            {/if}
            {#if isLoading && !isStreaming && messages[messages.length - 1]?.role === 'user'}
                <div class="flex justify-start">
                    <div class="rounded-xl bg-sunken px-3.5 py-2 text-sm text-muted" role="status">Thinking...</div>
                </div>
            {/if}
        </div>

        <form data-aac-transient onsubmit={(e) => { e.preventDefault(); handleSubmit(); return false; }} class="flex items-center gap-2 border-t border-line p-3">
            <input
                type="text"
                aria-label="Message"
                bind:value={input}
                placeholder="Type your message..."
                disabled={isLoading}
                class="block min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:ring-1 focus:ring-accent disabled:bg-sunken disabled:text-muted"
            />
            <Button variant="primary" type="submit" disabled={isLoading || !input.trim()}>
                {#if isLoading}
                    <Spinner /><span class="sr-only">Sending</span>
                {:else}
                    <Icon name="send" size={15} />Send
                {/if}
            </Button>
        </form>
    </div>
</div>

<!-- Delete Chat Confirmation Modal -->
<ConfirmationModal
    bind:isOpen={showDeleteChatModal}
    bind:isLoading={isDeletingChat}
    title="Delete Chat"
    message="Are you sure you want to delete this chat? This action cannot be undone."
    confirmText="Delete"
    variant="danger"
    onconfirm={confirmDeleteChat}
    oncancel={cancelDeleteChat}
/>
