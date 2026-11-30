<script>
	import { browser } from '$app/environment';
	import Login from '$lib/components/Login.svelte';
	import Signup from '$lib/components/Signup.svelte';
	import HomeOverview from '$lib/components/home/HomeOverview.svelte';
	import { user } from '$lib/stores/userStore';
	import { onMount, onDestroy } from 'svelte';
	import { _, locale } from '$lib/i18n';
	import { apiFetch } from '$lib/services/apiClient';
	import { getMyProfile } from '$lib/services/adminService';
	import { renderMarkdownSafe } from '$lib/utils/sanitize';

	// Track mount status so async fetches that resolve after the user
	// navigates away don't write state to a destroyed component. Also tag
	// each loadNews() invocation so a slow request from a previous locale
	// doesn't overwrite content for the current locale. (#353, H5)
	let isMounted = true;
	let newsLoadId = 0;
	onDestroy(() => { isMounted = false; });

	let config = $state(null);
	let authMode = $state('login'); // 'login' or 'signup'

	// Dashboard state
	/** @type {any} */
	let profileData = $state(null);
	let isLoadingProfile = $state(false);
	/** @type {string | null} */
	let profileError = $state(null);

	// News / Help state
	let newsContent = $state('');
	let isLoadingNews = $state(true);

	$effect(() => {
		if (browser && window.LAMB_CONFIG) {
			config = window.LAMB_CONFIG;
		}
	});

	// Function to load user profile for dashboard
	async function loadProfile() {
		if (!$user.isLoggedIn || !$user.token) {
			return;
		}

		try {
			isLoadingProfile = true;
			profileError = null;
			const data = await getMyProfile($user.token);
			if (!isMounted) return;
			profileData = data;
		} catch (error) {
			if (!isMounted) return;
			if (error instanceof Error && error.message.startsWith('Session expired')) return;
			console.error('Error loading profile:', error);
			profileError = error instanceof Error ? error.message : 'Failed to load profile';
			profileData = null;
		} finally {
			if (isMounted) isLoadingProfile = false;
		}
	}

	// Function to load news content
	async function loadNews() {
		if (!$user.isLoggedIn) {
			isLoadingNews = false;
			return;
		}

		// Tag this invocation; a slow request from a previous locale must
		// not overwrite content for the current one. (#353, H5)
		const myLoadId = ++newsLoadId;
		isLoadingNews = true;

		try {
			const currentLang = $locale || 'en';
			const response = await apiFetch(`news/${currentLang}`, {
				headers: { 'Content-Type': 'application/json' }
			});

			if (!isMounted || myLoadId !== newsLoadId) return;

			if (response.ok) {
				const data = await response.json();
				if (!isMounted || myLoadId !== newsLoadId) return;
				if (data.success && data.content && data.content.trim()) {
					newsContent = renderMarkdownSafe(data.content);
				} else {
					newsContent = '';
				}
			} else if (response.status === 404) {
				// Fallback to English
				const fallbackResponse = await apiFetch('news/en', {
					headers: { 'Content-Type': 'application/json' }
				});

				if (!isMounted || myLoadId !== newsLoadId) return;

				if (fallbackResponse.ok) {
					const fallbackData = await fallbackResponse.json();
					if (!isMounted || myLoadId !== newsLoadId) return;
					if (fallbackData.success && fallbackData.content && fallbackData.content.trim()) {
						newsContent = renderMarkdownSafe(fallbackData.content);
					} else {
						newsContent = '';
					}
				} else {
					newsContent = '';
				}
			} else if (response.status === 503) {
				try {
					const cacheData = await response.json();
					if (!isMounted || myLoadId !== newsLoadId) return;
					if (cacheData.success && cacheData.content) {
						newsContent = renderMarkdownSafe(cacheData.content);
					} else {
						newsContent = '';
					}
				} catch (e) {
					if (!isMounted || myLoadId !== newsLoadId) return;
					newsContent = '';
				}
			} else {
				newsContent = '';
			}
		} catch (error) {
			if (!isMounted || myLoadId !== newsLoadId) return;
			// apiFetch already redirected on session expiry — don't paint a stale error.
			if (error instanceof Error && error.message.startsWith('Session expired')) return;
			newsContent = '';
			console.error('Error fetching news:', error);
		} finally {
			if (isMounted && myLoadId === newsLoadId) isLoadingNews = false;
		}
	}

	// Load data when component mounts
	onMount(() => {
		if ($user.isLoggedIn) {
			loadProfile();
			loadNews();
		}
	});

	// Reload news when language changes
	$effect(() => {
		if ($locale && $user.isLoggedIn) {
			loadNews();
		}
	});

	// Auth mode functions
	function showLogin() {
		authMode = 'login';
	}
	function showSignup() {
		authMode = 'signup';
	}
</script>

{#if $user.isLoggedIn}
	<HomeOverview
		profile={profileData}
		isLoading={isLoadingProfile}
		error={profileError}
		onRetry={loadProfile}
		{newsContent}
		{isLoadingNews}
	/>
{:else}
	<!-- Signed out: the name of the product, then sign in or sign up -->
	<div class="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-10">
		<div class="text-center">
			<p class="text-3xl font-bold tracking-wide text-ink">LAMB</p>
			<p class="mt-1 text-sm text-muted">{$locale ? $_('app.tagline', { default: 'Learning Assistants Manager and Builder' }) : 'Learning Assistants Manager and Builder'}</p>
		</div>
		{#if authMode === 'login'}
			<Login on:show-signup={showSignup} />
		{:else}
			<Signup on:show-login={showLogin} />
		{/if}
	</div>
{/if}
