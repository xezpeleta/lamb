/**
 * What the sections of organization administration share: where the API is, who is asking,
 * and a few small helpers. Each section makes its own requests.
 */
import { onDestroy } from 'svelte';
import { get } from 'svelte/store';
import { isAxiosError } from 'axios';
// Shared axios instance: bearer-token auto-attach + global 401 redirect.
// Replaces the raw axios import so a mid-session token expiry no longer
// leaves the admin panel showing "Failed to fetch" banners. (#353, M4)
import { apiAxios } from '$lib/services/apiClient';
import { user } from '$lib/stores/userStore';

/** @type {any} */ (apiAxios).isAxiosError = isAxiosError;
/** The shared axios instance, with `isAxiosError` as the sections use it. */
export const axios =
	/** @type {import('axios').AxiosInstance & { isAxiosError: typeof isAxiosError }} */ (apiAxios);

export const API_BASE = '/creator/admin';

/**
 * @param {string} endpoint
 */
export function getApiUrl(endpoint) {
	return `${API_BASE}${endpoint}`;
}

/** The token of the session, or null when nobody is signed in. @returns {string | null} */
export function getAuthToken() {
	const userData = get(user);
	if (!userData || !userData.isLoggedIn || !userData.token) {
		console.error('No authentication token available. User must be logged in.');
		return null;
	}
	return userData.token;
}

/** The query string that names the organization being managed. @param {string} org */
export const orgParam = (org) => (org ? `?org=${org}` : '');

/**
 * A `setTimeout` whose pending timers are cleared when the component is destroyed.
 * Call it while the component initialises.
 * @returns {(fn: () => void, ms: number) => void}
 */
export function useTimeouts() {
	/** @type {Set<ReturnType<typeof setTimeout>>} */
	const pending = new Set();
	onDestroy(() => pending.forEach(clearTimeout));
	return (fn, ms) => {
		const id = setTimeout(() => {
			pending.delete(id);
			fn();
		}, ms);
		pending.add(id);
	};
}

// --- Presentation ---
export const checkClass = 'h-4 w-4 rounded border-line text-accent focus:ring-accent';

/**
 * @param {string} status
 * @returns {'success' | 'danger' | 'neutral'}
 */
export const statusTone = (status) =>
	status === 'working' ? 'success' : status === 'error' ? 'danger' : 'neutral';
