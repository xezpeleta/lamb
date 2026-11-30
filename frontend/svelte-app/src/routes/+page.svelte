<script>
	import { browser } from '$app/environment';
	import Login from '$lib/components/Login.svelte';
	import Signup from '$lib/components/Signup.svelte';
	import HomeOverview from '$lib/components/home/HomeOverview.svelte';
	import { user } from '$lib/stores/userStore';
	import { onDestroy, untrack } from 'svelte';
	import { _, locale } from '$lib/i18n';
	import { apiFetch } from '$lib/services/apiClient';
	import { getMyProfile } from '$lib/services/adminService';
	import { renderMarkdownSafe } from '$lib/utils/sanitize';
	import { base } from '$app/paths';
	import LanguageSelector from '$lib/components/LanguageSelector.svelte';
	import { VERSION_INFO } from '$lib/version.js';

	/** A text of the interface, or its English until the language has loaded. @type {(key: string, fallback: string) => string} */
	let text = $derived((key, fallback) => ($locale ? $_(key, { default: fallback }) : fallback));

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
	// The profile of whoever is signed in: on arrival, and again after signing in on this same
	// page (the page is not mounted again then, so mounting alone would miss it).
	let profileFor = '';
	$effect(() => {
		const token = $user.isLoggedIn ? $user.token : null;
		if (!token) { profileFor = ''; profileData = null; return; }
		if (profileFor === token) return;
		profileFor = token;
		untrack(() => loadProfile());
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
	<!-- Signed out: one centred column; the mark, the form in a card, and a quiet line about LAMB -->
	<div class="relative flex min-h-screen flex-col items-center bg-canvas px-4">
		<div class="absolute top-4 right-4"><LanguageSelector size="small" /></div>

		<div class="flex w-full max-w-sm flex-1 flex-col justify-center py-16">
			<div class="mb-8 flex flex-col items-center gap-3">
				<img src="{base}/img/lamb_icon.png" alt="" class="h-12 w-12 rounded-2xl border border-line bg-surface object-contain p-1.5 shadow-sm" />
				<span class="text-sm font-bold tracking-[0.25em] text-ink">LAMB</span>
			</div>
			<div class="auth-card rounded-2xl border border-line bg-surface p-6 sm:p-8">
				{#if authMode === 'login'}
					<Login on:show-signup={showSignup} />
				{:else}
					<Signup on:show-login={showLogin} />
				{/if}
			</div>
		</div>

		<p class="pb-6 text-center text-xs text-muted">
			{text('app.tagline', 'Learning Assistants Manager and Builder')} · v{VERSION_INFO.version} ·
			<a href="https://lamb-project.org" target="_blank" rel="noopener noreferrer" class="whitespace-nowrap hover:text-ink hover:underline">lamb-project.org</a>
		</p>
	</div>
{/if}

<style>
	/* A soft lift for the sign-in card: a hairline and a wide, faint shadow. */
	.auth-card {
		box-shadow: 0 1px 2px rgb(22 23 27 / 0.04), 0 12px 32px -16px rgb(22 23 27 / 0.16);
	}
</style>
