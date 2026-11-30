<script module>
	/** Stroke icons on a 24px grid. Add a name here before using it. */
	export const ICONS = {
		home: 'M3 11l9-8 9 8M5 10v10h14V10',
		assistant: 'M12 3v4M5 7h14v12H5zM9 12h.01M15 12h.01M9 16h6',
		book: 'M5 4h14v16H7a2 2 0 010-4h12M5 4v14',
		library: 'M4 4v16M9 4v16M14 5l5 14M4 20h6',
		grid: 'M4 4h16v16H4zM4 10h16M10 4v16',
		file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
		cap: 'M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5',
		link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
		scenario: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
		organization: 'M4 21V5l8-2v18M12 9l8 2v10M2 21h20M7 8h2M7 12h2M7 16h2',
		system: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M16 4v4M10 10v4M18 16v4',
		key: 'M14 10a4 4 0 10-3.5 4L12 15.5h2V18h2.5v2.5H20V17l-6.2-6.2A4 4 0 0014 10zM9 9h.01',
		spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z',
		search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4',
		plus: 'M12 5v14M5 12h14',
		chevronRight: 'M9 6l6 6-6 6',
		chevronDown: 'M6 9l6 6 6-6',
		menu: 'M4 6h16M4 12h16M4 18h16',
		close: 'M6 6l12 12M18 6L6 18',
		copy: 'M9 9h11v11H9zM5 15V4h11',
		more: 'M5 12h.01M12 12h.01M19 12h.01',
		check: 'M5 12l5 5 9-10',
		external: 'M14 5h5v5M19 5l-8 8M11 7H6v11h11v-5',
		download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
		upload: 'M12 16V5M7 9l5-5 5 5M5 20h14',
		trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5',
		edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
		eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
		refresh: 'M20 11a8 8 0 00-14.9-3M4 4v4h4M4 13a8 8 0 0014.9 3M20 20v-4h-4',
		users: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3 3-5 6-5s6 2 6 5M16 5a3 3 0 010 6M17 15c2 .5 4 2 4 5',
		chevronLeft: 'M15 6l-6 6 6 6',
		chevronUp: 'M6 15l6-6 6 6',
		info: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v5M12 8h.01',
		warning: 'M12 4l9 16H3zM12 10v4M12 17h.01',
		folder: 'M3 6h6l2 2h10v11H3z',
		chat: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
		play: 'M7 5l11 7-11 7z',
		stop: 'M6 6h12v12H6z',
		settings: 'M12 9a3 3 0 100 6 3 3 0 000-6zM12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2',
		calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
		clock: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2',
		arrowLeft: 'M19 12H5M11 6l-6 6 6 6',
		arrowRight: 'M5 12h14M13 6l6 6-6 6',
		user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
		lock: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3',
		globe: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
		send: 'M4 12l16-8-6 16-3-7z',
		paperclip: 'M20 11l-8 8a5 5 0 01-7-7l8-8a3 3 0 015 5l-8 8a2 2 0 01-3-3l7-7',
		image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01',
		chart: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6',
		minus: 'M5 12h14',
		save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
		share: 'M8 12l8-5M8 12l8 5M6 14a2 2 0 100-4 2 2 0 000 4zM18 9a2 2 0 100-4 2 2 0 000 4zM18 19a2 2 0 100-4 2 2 0 000 4z',
		history: 'M4 12a8 8 0 108-8 8 8 0 00-6 3M4 4v4h4M12 8v4l3 2',
		question: 'M12 3a9 9 0 100 18 9 9 0 000-18zM9 10a3 3 0 115 2c-1 1-2 1-2 3M12 17h.01',
		filter: 'M4 5h16l-6 8v6l-4-2v-4z',
		mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
		database: 'M5 6c0-2 3-3 7-3s7 1 7 3-3 3-7 3-7-1-7-3zM5 6v12c0 2 3 3 7 3s7-1 7-3V6M5 12c0 2 3 3 7 3s7-1 7-3',
		star: 'M12 4l2 5 6 1-4 4 1 6-5-3-5 3 1-6-4-4 6-1z',
		logout: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9'
	};
</script>

<script>
	/** @type {{ name: keyof typeof ICONS, size?: number, class?: string }} */
	let { name, size = 18, class: className = '' } = $props();
</script>

<svg
	class="shrink-0 {className}"
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width={name === 'more' ? 2.6 : 1.7}
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"><path d={ICONS[name]} /></svg
>
