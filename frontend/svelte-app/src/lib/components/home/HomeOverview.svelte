<script>
	import { _, locale } from '$lib/i18n';
	import { user } from '$lib/stores/userStore';
	import { base } from '$app/paths';
	import { Badge, Button, Card, Dialog, Icon, PageHeader } from '$lib/ui';

	/**
	 * The signed-in home page: what the teacher has, what was shared with them, and the news.
	 * @type {{ profile?: any, isLoading?: boolean, error?: string | null, onRetry?: () => void, newsContent?: string, isLoadingNews?: boolean }}
	 */
	let { profile = null, isLoading = false, error = null, onRetry = () => {}, newsContent = '', isLoadingNews = false } = $props();

	const RECENT = 6;
	let owned = $derived(profile?.owned);
	let assistants = $derived(owned?.assistants?.items ?? []);

	/** The other things a teacher builds, as one row of links with their counts. */
	let sections = $derived(
		/** @type {{ href: string, icon: any, label: string, total: number, detail: string }[]} */ (owned
			? [
					{ href: '/knowledgebases', icon: 'book', label: $_('home.dashboard.knowledgeBases', { default: 'Knowledge Bases' }), total: owned.knowledge_bases.total, detail: `${owned.knowledge_bases.shared} ${$_('home.dashboard.shared', { default: 'shared' })}` },
					{ href: '/evaluaitor', icon: 'grid', label: $_('home.dashboard.rubrics', { default: 'Rubrics' }), total: owned.rubrics.total, detail: `${owned.rubrics.public} ${$_('home.dashboard.public', { default: 'public' })}` },
					{ href: '/prompt-templates', icon: 'file', label: $_('home.dashboard.templates', { default: 'Prompt Templates' }), total: owned.templates.total, detail: `${owned.templates.shared} ${$_('home.dashboard.shared', { default: 'shared' })}` }
				]
			: [])
	);

	/** Everything shared with this teacher, in one list, each row saying what it is and whose. */
	let shared = $derived.by(() => {
		const from = profile?.shared_with_me;
		if (!from) return [];
		/** @param {any} item */
		const owner = (item) => item.owner_name || item.owner_email || '';
		return [
			...(from.assistants?.items ?? []).map((/** @type {any} */ a) => ({ key: `a${a.id}`, name: a.name, href: `/assistants?view=detail&id=${a.id}`, kind: $_('home.dashboard.assistants', { default: 'Assistants' }), owner: owner(a) })),
			...(from.knowledge_bases?.items ?? []).map((/** @type {any} */ k) => ({ key: `k${k.kb_id}`, name: k.kb_name, href: `/knowledgebases?view=detail&id=${k.kb_id}`, kind: $_('home.dashboard.knowledgeBases', { default: 'Knowledge Bases' }), owner: owner(k) })),
			...(from.rubrics?.items ?? []).map((/** @type {any} */ r, /** @type {number} */ i) => ({ key: `r${i}`, name: r.title, href: '/evaluaitor', kind: $_('home.dashboard.rubrics', { default: 'Rubrics' }), owner: owner(r) })),
			...(from.templates?.items ?? []).map((/** @type {any} */ t, /** @type {number} */ i) => ({ key: `t${i}`, name: t.name, href: '/prompt-templates', kind: $_('home.dashboard.templates', { default: 'Prompt Templates' }), owner: owner(t) }))
		];
	});

	let roleLabel = $derived.by(() => {
		const role = profile?.organization?.role;
		return role ? $_(`home.dashboard.orgRole.${role}`, { default: role.charAt(0).toUpperCase() + role.slice(1) }) : '';
	});

	// --- News: shown once in a dialog, and again only when its text changes ---
	// What was seen is remembered in this browser, per account and language (the news is one
	// file per language, and the server gives its text without a version).
	/** @param {string} text */
	function fingerprint(text) {
		let hash = 5381;
		for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
		return `${text.length}:${hash}`;
	}
	let newsKey = $derived(`lamb-news-seen:${$user.email || ''}:${$locale || 'en'}`);
	let newsPrint = $derived(newsContent ? fingerprint(newsContent) : '');
	let seenPrint = $state('');
	$effect(() => {
		try { seenPrint = localStorage.getItem(newsKey) || ''; } catch (_) { seenPrint = ''; }
	});
	let newsUnread = $derived(!!newsPrint && newsPrint !== seenPrint);
	let newsOpen = $state(false);
	let newsExpanded = $state(false);
	/** Opened by itself for news not seen yet, once per visit to the page. */
	let offered = false;
	$effect(() => {
		if (offered || isLoadingNews || !newsUnread) return;
		offered = true;
		newsExpanded = false;
		newsOpen = true;
	});
	function readNews() {
		newsExpanded = true;
		newsOpen = true;
	}
	function closeNews() {
		newsOpen = false;
		seenPrint = newsPrint;
		try { localStorage.setItem(newsKey, newsPrint); } catch (_) { /* a private window: it will be offered again */ }
	}

	function startLegatus() {
		window.dispatchEvent(new Event('aac-new-conversation'));
	}
</script>

<div class="mx-auto flex w-full max-w-6xl flex-col gap-6">
	<PageHeader
		title={profile ? $_('home.dashboard.welcome', { default: 'Welcome back, {name}!', values: { name: profile.user.name || profile.user.email } }) : $_('nav.home', { default: 'Home' })}
		description={profile?.organization ? [profile.organization.name, roleLabel].filter(Boolean).join(' · ') : ''}
	>
		{#snippet actions()}
			<Button variant="primary" href="{base}/assistants?view=create"><Icon name="plus" />{$_('home.dashboard.createAssistant', { default: 'Create Assistant' })}</Button>
		{/snippet}
	</PageHeader>

	{#if error}
		<div role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger-soft px-5 py-4 text-sm text-danger">
			<span class="font-medium">{error}</span>
			<Button size="sm" onclick={onRetry}>{$_('home.dashboard.retry', { default: 'Try Again' })}</Button>
		</div>
	{/if}

	<div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
		<div class="flex min-w-0 flex-col gap-6">
			<Card title={$_('home.dashboard.assistants', { default: 'Assistants' })} padded={false}>
				{#snippet aside()}
					{#if owned}
						<span class="text-xs text-muted tabular-nums">
							{owned.assistants.total} {$_('home.dashboard.total', { default: 'total' })} · {owned.assistants.published} {$_('home.dashboard.published', { default: 'published' })}
						</span>
					{/if}
				{/snippet}
				{#if isLoading && !profile}
					<p class="px-5 pb-5 text-sm text-muted" role="status">{$_('home.dashboard.loading', { default: 'Loading your dashboard...' })}</p>
				{:else if assistants.length}
					<ul class="border-t border-line">
						{#each assistants.slice(0, RECENT) as assistant (assistant.id)}
							<li class="relative flex items-center gap-4 border-b border-line px-5 py-3 hover:bg-canvas">
								<div class="min-w-0 flex-1">
									<a href="{base}/assistants?view=detail&id={assistant.id}" class="block truncate text-sm font-semibold text-ink after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-accent">{(assistant.name || '').replace(/^\d+_/, '')}</a>
									{#if assistant.description}<p class="truncate text-sm text-muted">{assistant.description}</p>{/if}
								</div>
								{#if assistant.published}
									<Badge tone="success" dot>{$_('common.published', { default: 'Published' })}</Badge>
								{:else}
									<Badge dot>{$_('home.dashboard.draft', { default: 'Draft' })}</Badge>
								{/if}
								<Icon name="chevronRight" size={16} class="text-muted" />
							</li>
						{/each}
					</ul>
					<a href="{base}/assistants" class="block px-5 py-3 text-sm font-semibold text-accent hover:underline">{$_('home.dashboard.viewAll', { default: 'View all' })}</a>
				{:else}
					<p class="px-5 pb-5 text-sm text-muted">{$_('home.dashboard.noAssistants', { default: 'You have no assistants yet.' })}</p>
				{/if}
			</Card>

			{#if sections.length}
				<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
					{#each sections as section (section.href)}
						<a href="{base}{section.href}" class="flex flex-col gap-2 rounded-xl border border-line bg-surface px-5 py-4 hover:border-muted focus-visible:outline-2 focus-visible:outline-accent">
							<span class="flex items-center gap-2 text-sm font-semibold text-ink"><Icon name={section.icon} class="text-muted" />{section.label}</span>
							<span class="flex items-baseline gap-2">
								<span class="text-2xl leading-none font-bold text-ink tabular-nums">{section.total}</span>
								<span class="text-xs text-muted">{section.detail}</span>
							</span>
						</a>
					{/each}
				</div>
			{/if}

			{#if profile}
				<Card title={$_('home.dashboard.sharedWithMe', { default: 'Shared with Me' })} padded={false}>
					{#if shared.length}
						<ul class="border-t border-line">
							{#each shared as item (item.key)}
								<li class="relative flex items-center gap-4 border-b border-line px-5 py-3 last:border-b-0 hover:bg-canvas">
									<div class="min-w-0 flex-1">
										<a href="{base}{item.href}" class="block truncate text-sm font-semibold text-ink after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-accent">{item.name}</a>
										<p class="truncate text-sm text-muted">{[item.kind, item.owner && `${$_('home.dashboard.sharedBy', { default: 'Shared by' })} ${item.owner}`].filter(Boolean).join(' · ')}</p>
									</div>
									<Icon name="chevronRight" size={16} class="text-muted" />
								</li>
							{/each}
						</ul>
					{:else}
						<p class="px-5 pb-5 text-sm text-muted">{$_('home.dashboard.noSharedResources', { default: 'Nothing shared with you yet' })}</p>
					{/if}
				</Card>
			{/if}
		</div>

		<div class="flex min-w-0 flex-col gap-6">
			<Card>
				<div class="flex flex-col items-start gap-3">
					<h2 class="flex items-center gap-2 text-sm font-bold text-ai"><Icon name="spark" />{$_('home.dashboard.agent.title', { default: 'LAMB LEGATUS' })}</h2>
					<p class="text-sm text-muted">{$_('home.dashboard.agent.description', { default: 'Talk to the AI assistant to get help, create assistants, learn about LAMB, or troubleshoot issues.' })}</p>
					<Button variant="ai" onclick={startLegatus}>{$_('home.dashboard.agent.cta', { default: 'Start conversation' })}</Button>
				</div>
			</Card>

			<Card title={$_('home.help.title', { default: 'Help & News' })}>
				{#snippet aside()}
					{#if newsUnread}<Badge tone="success">{$_('home.help.unread', { default: 'New' })}</Badge>{/if}
				{/snippet}
				{#if isLoadingNews}
					<p class="text-sm text-muted" role="status">{$_('home.help.loadingNews', { default: 'Loading news...' })}</p>
				{:else if newsContent}
					<div class="flex flex-col items-start gap-3">
						<p class="text-sm text-muted">{$_('home.help.summary', { default: 'Latest updates and information about LAMB.' })}</p>
						<Button onclick={readNews}>{$_('home.help.read', { default: 'Read' })}</Button>
					</div>
				{:else}
					<p class="text-sm text-muted">{$_('home.help.noNews', { default: 'No news to display.' })}</p>
				{/if}
			</Card>
		</div>
	</div>
</div>

<Dialog open={newsOpen} title={$_('home.help.title', { default: 'Help & News' })} onclose={closeNews} size="lg" id="home-news">
	<!-- The beginning only, until the reader asks for the rest -->
	<div class="prose prose-sm max-w-none text-ink {newsExpanded ? '' : 'max-h-44 overflow-hidden'}" data-news-body>{@html newsContent}</div>
	{#snippet footer()}
		{#if !newsExpanded}
			<Button onclick={() => (newsExpanded = true)}>{$_('home.help.seeMore', { default: 'See more' })}</Button>
		{/if}
		<Button variant="primary" onclick={closeNews}>{$_('help.close', { default: 'Close' })}</Button>
	{/snippet}
</Dialog>
