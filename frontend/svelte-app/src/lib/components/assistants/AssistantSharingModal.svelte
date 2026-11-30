<script>
	import { onMount } from 'svelte';
	import { browser } from '$app/environment';
	import { _ } from 'svelte-i18n';
	import { getApiUrl } from '$lib/config';
	import { Alert, Button, Dialog, Spinner, inputClass } from '$lib/ui';

	// Props
	let { 
		assistant = null,
		token = '',
		onClose = () => {},
		onSaved = () => {}
	} = $props();

	// State - ALL must use $state()
	let sharedUsers = $state([]);
	let availableUsers = $state([]);
	let selectedShared = $state([]);
	let selectedAvailable = $state([]);
	let loading = $state(false);
	let saving = $state(false);
	let errorMessage = $state('');
	let successMessage = $state('');
	let searchShared = $state('');
	let searchAvailable = $state('');

	// Computed - filtered lists
	let filteredShared = $derived(
		sharedUsers.filter(user => 
			user.name.toLowerCase().includes(searchShared.toLowerCase()) ||
			user.email.toLowerCase().includes(searchShared.toLowerCase())
		)
	);

	let filteredAvailable = $derived(
		availableUsers.filter(user => 
			user.name.toLowerCase().includes(searchAvailable.toLowerCase()) ||
			user.email.toLowerCase().includes(searchAvailable.toLowerCase())
		)
	);

	// Computed - button disabled states (ensure reactivity)
	let canMoveLeft = $derived(selectedShared.length > 0);
	let canMoveRight = $derived(selectedAvailable.length > 0);
	let canMoveAllLeft = $derived(sharedUsers.length > 0);
	let canMoveAllRight = $derived(availableUsers.length > 0);

	// Load data on mount
	onMount(() => {
		if (browser && assistant) {
			loadData();
		}
	});

	async function loadData() {
		loading = true;
		errorMessage = '';
		
		try {
			// Load both lists in parallel
			const [currentShares, orgUsers] = await Promise.all([
				fetchCurrentShares(),
				fetchOrganizationUsers()
			]);

			// Split org users into shared and available (using email as identifier)
			const sharedUserEmails = new Set(currentShares.map(s => s.user_email));
			
			sharedUsers = orgUsers
				.filter(u => sharedUserEmails.has(u.email))
				.sort((a, b) => a.name.localeCompare(b.name));
			
			availableUsers = orgUsers
				.filter(u => !sharedUserEmails.has(u.email))
				.sort((a, b) => a.name.localeCompare(b.name));

		} catch (error) {
			errorMessage = error.message || 'Failed to load users';
		} finally {
			loading = false;
		}
	}

	async function fetchCurrentShares() {
		const response = await fetch(
			getApiUrl(`/lamb/assistant-sharing/shares/${assistant.id}`),
			{
				headers: {
					'Authorization': `Bearer ${token}`
				}
			}
		);

		if (!response.ok) {
			throw new Error('Failed to load current shares');
		}

		return response.json();
	}

	async function fetchOrganizationUsers() {
		const response = await fetch(
			getApiUrl('/lamb/assistant-sharing/organization-users'),
			{
				headers: {
					'Authorization': `Bearer ${token}`
				}
			}
		);

		if (response.status === 403) {
			throw new Error('Sharing is not enabled for your organization');
		}

		if (!response.ok) {
			throw new Error('Failed to load organization users');
		}

		return response.json();
	}

	// Move selected available users to shared (using email as identifier)
	function moveToShared() {
		if (selectedAvailable.length === 0) return;
		
		const toMove = availableUsers.filter(u => selectedAvailable.includes(u.email));
		availableUsers = availableUsers.filter(u => !selectedAvailable.includes(u.email));
		sharedUsers = [...sharedUsers, ...toMove].sort((a, b) => a.name.localeCompare(b.name));
		selectedAvailable = [];
	}

	// Move selected shared users to available (using email as identifier)
	function moveToAvailable() {
		if (selectedShared.length === 0) return;
		
		const toMove = sharedUsers.filter(u => selectedShared.includes(u.email));
		sharedUsers = sharedUsers.filter(u => !selectedShared.includes(u.email));
		availableUsers = [...availableUsers, ...toMove].sort((a, b) => a.name.localeCompare(b.name));
		selectedShared = [];
	}

	// Move ALL available to shared
	function moveAllToShared() {
		sharedUsers = [...sharedUsers, ...availableUsers].sort((a, b) => a.name.localeCompare(b.name));
		availableUsers = [];
		selectedAvailable = [];
	}

	// Move ALL shared to available
	function moveAllToAvailable() {
		availableUsers = [...availableUsers, ...sharedUsers].sort((a, b) => a.name.localeCompare(b.name));
		sharedUsers = [];
		selectedShared = [];
	}

	// Save changes
	async function saveChanges() {
		saving = true;
		errorMessage = '';
		successMessage = '';

		try {
			const userEmails = sharedUsers.map(u => u.email);
			
			const response = await fetch(
				getApiUrl(`/lamb/assistant-sharing/shares/${assistant.id}`),
				{
					method: 'PUT',
					headers: {
						'Authorization': `Bearer ${token}`,
						'Content-Type': 'application/json'
					},
					body: JSON.stringify({ user_emails: userEmails })
				}
			);

			if (!response.ok) {
				const error = await response.json();
				throw new Error(error.detail || 'Failed to save changes');
			}

			successMessage = 'Sharing changes saved successfully!';
			
			// Notify parent and close after short delay
			setTimeout(() => {
				onSaved();
				onClose();
			}, 1000);

		} catch (error) {
			errorMessage = error.message || 'Failed to save changes';
		} finally {
			saving = false;
		}
	}

	// Toggle checkbox selection (using email as identifier)
	function toggleShared(userEmail) {
		if (selectedShared.includes(userEmail)) {
			selectedShared = selectedShared.filter(email => email !== userEmail);
		} else {
			selectedShared = [...selectedShared, userEmail];
		}
		console.log('Selected shared users:', selectedShared);
	}

	function toggleAvailable(userEmail) {
		if (selectedAvailable.includes(userEmail)) {
			selectedAvailable = selectedAvailable.filter(email => email !== userEmail);
		} else {
			selectedAvailable = [...selectedAvailable, userEmail];
		}
		console.log('Selected available users:', selectedAvailable);
	}
</script>

{#snippet panel(/** @type {string} */ title, /** @type {any[]} */ users, /** @type {string[]} */ selected, /** @type {(email: string) => void} */ toggle, /** @type {string} */ empty)}
	<div class="max-h-72 min-h-40 overflow-y-auto rounded-lg border border-line" role="group" aria-label={title}>
		{#each users as user (user.email)}
			<label class="flex cursor-pointer items-center gap-3 border-b border-line px-3 py-2 last:border-b-0 hover:bg-canvas">
				<input type="checkbox" class="rounded border-line text-accent focus:ring-accent" checked={selected.includes(user.email)} onchange={() => toggle(user.email)} />
				<span class="min-w-0 flex-1">
					<span class="block truncate text-sm font-semibold text-ink">{user.name}</span>
					<span class="block truncate text-sm text-muted">{user.email}</span>
				</span>
			</label>
		{:else}
			<p class="px-3 py-6 text-center text-sm text-muted">{empty}</p>
		{/each}
	</div>
{/snippet}

<Dialog open={true} title="Manage Shared Users" onclose={() => onClose()} busy={saving} size="xl" id="assistant-sharing">
	{#if loading}
		<p class="flex items-center gap-2 py-6 text-sm text-muted" role="status"><Spinner />Loading users...</p>
	{:else if errorMessage && !sharedUsers.length && !availableUsers.length}
		<Alert tone="danger">{errorMessage}</Alert>
	{:else}
		<div class="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
			<div class="flex min-w-0 flex-col gap-2">
				<h4 class="text-sm font-bold text-ink">Shared Users <span class="font-medium text-muted tabular-nums">({sharedUsers.length})</span></h4>
				<input type="text" placeholder="Search shared users..." aria-label="Search shared users" bind:value={searchShared} class={inputClass} />
				{@render panel('Shared Users', filteredShared, selectedShared, toggleShared, $_('assistants.sharing.noShares', { default: 'This assistant is not shared with anyone yet.' }))}
			</div>

			<div class="flex flex-row justify-center gap-2 md:flex-col md:pt-16">
				<Button class="font-mono" onclick={moveAllToShared} disabled={!canMoveAllRight} aria-label="Move all to shared" title="Share with ALL users">&lt;&lt;</Button>
				<Button class="font-mono" onclick={moveToShared} disabled={!canMoveRight} aria-label="Add selected to shared" title="Add selected to shared">&lt;</Button>
				<Button class="font-mono" onclick={moveToAvailable} disabled={!canMoveLeft} aria-label="Unshare selected" title="Unshare selected">&gt;</Button>
				<Button class="font-mono" onclick={moveAllToAvailable} disabled={!canMoveAllLeft} aria-label="Move all to available" title="Unshare ALL">&gt;&gt;</Button>
			</div>

			<div class="flex min-w-0 flex-col gap-2">
				<h4 class="text-sm font-bold text-ink">Available Users <span class="font-medium text-muted tabular-nums">({availableUsers.length})</span></h4>
				<input type="text" placeholder="Search available users..." aria-label="Search available users" bind:value={searchAvailable} class={inputClass} />
				{@render panel('Available Users', filteredAvailable, selectedAvailable, toggleAvailable, $_('assistants.sharing.noAvailable', { default: 'Nobody else to share with.' }))}
			</div>
		</div>
		{#if errorMessage}
			<Alert tone="danger" class="mt-4">{errorMessage}</Alert>
		{/if}
		{#if successMessage}
			<Alert tone="success" class="mt-4">{successMessage}</Alert>
		{/if}
	{/if}
	{#snippet footer()}
		<Button onclick={() => onClose()} disabled={saving}>Cancel</Button>
		{#if !loading && !(errorMessage && !sharedUsers.length && !availableUsers.length)}
			<Button variant="primary" onclick={saveChanges} disabled={saving}>
				{#if saving}<Spinner />Saving...{:else}Save Changes{/if}
			</Button>
		{/if}
	{/snippet}
</Dialog>
