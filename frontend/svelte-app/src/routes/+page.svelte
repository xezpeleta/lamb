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
	import { base } from '$app/paths';
	import { Icon } from '$lib/ui';
	import LanguageSelector from '$lib/components/LanguageSelector.svelte';
	import { VERSION_INFO } from '$lib/version.js';

	/** A text of the interface, or its English until the language has loaded. @type {(key: string, fallback: string) => string} */
	let text = $derived((key, fallback) => ($locale ? $_(key, { default: fallback }) : fallback));
	/** What LAMB is, in three lines, for the sign-in page. @type {[any, string][]} */
	let heroPoints = $derived([
		['edit', text('auth.heroPoint1', 'Build an assistant without code: write its instructions, choose a model, add your course material.')],
		['cap', text('auth.heroPoint2', 'Publish it to Moodle or any LMS that speaks LTI.')],
		['lock', text('auth.heroPoint3', 'Open source and privacy-first: your institution keeps its data.')]
	]);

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
	<!-- Signed out: what LAMB is on one side, sign in or sign up on the other -->
	<div class="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
		<aside class="auth-brand relative hidden flex-col justify-between overflow-hidden bg-ink p-12 text-surface lg:flex">
			<div class="relative flex items-center gap-3">
				<img src="{base}/img/lamb_icon.png" alt="" class="h-10 w-10 rounded-xl bg-surface object-contain p-1" />
				<span class="text-xl font-bold tracking-wide">LAMB</span>
			</div>
			<div class="relative max-w-lg">
				<p class="text-4xl leading-[1.15] font-bold text-balance xl:text-5xl">{text('auth.heroTitle', 'AI learning assistants, built by teachers.')}</p>
				<ul class="mt-10 flex flex-col gap-5">
					{#each heroPoints as [icon, line] (icon)}
						<li class="flex items-start gap-4">
							<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface/10"><Icon name={icon} /></span>
							<span class="pt-1.5 text-sm leading-relaxed text-surface/80">{line}</span>
						</li>
					{/each}
				</ul>
			</div>
			<p class="relative text-xs text-surface/60">
				{text('app.tagline', 'Learning Assistants Manager and Builder')} · v{VERSION_INFO.version} ·
				<a href="https://lamb-project.org" target="_blank" rel="noopener noreferrer" class="underline hover:text-surface">lamb-project.org</a>
			</p>
		</aside>

		<section class="flex min-h-screen min-w-0 flex-col bg-canvas">
			<div class="flex items-center justify-between gap-3 p-5">
				<div class="flex items-center gap-2 lg:invisible">
					<img src="{base}/img/lamb_icon.png" alt="" class="h-8 w-8 rounded-lg object-contain" />
					<span class="text-lg font-bold tracking-wide text-ink">LAMB</span>
				</div>
				<LanguageSelector size="small" />
			</div>
			<div class="flex flex-1 items-center justify-center px-6 pt-4 pb-20">
				<div class="w-full max-w-sm">
					{#if authMode === 'login'}
						<Login on:show-signup={showSignup} />
					{:else}
						<Signup on:show-login={showLogin} />
					{/if}
				</div>
			</div>
		</section>
	</div>
{/if}

<style>
	/* The brand side: a faint dot grid and one soft light in the accent colour. Decoration only. */
	.auth-brand::before {
		content: '';
		position: absolute;
		inset: 0;
		background-image: radial-gradient(var(--color-surface) 1px, transparent 1px);
		background-size: 24px 24px;
		opacity: 0.08;
	}
	.auth-brand::after {
		content: '';
		position: absolute;
		right: -12rem;
		bottom: -14rem;
		width: 34rem;
		height: 34rem;
		border-radius: 9999px;
		background: var(--color-accent);
		filter: blur(90px);
		opacity: 0.55;
	}
</style>
