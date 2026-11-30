import { writable } from 'svelte/store';

/**
 * Counts the times a section was asked to start over. The layout recreates the page when it
 * changes, so a page deep in a sub-view that has no address of its own (an editor opened from a
 * list) goes back to its first view.
 */
export const navReset = writable(0);

/**
 * Called when the link of the section already in view is clicked: the address does not change,
 * so nothing would happen. A page with unsaved work listens for `lamb:section-reset` and calls
 * preventDefault() to stay as it is.
 * @returns {boolean} whether the section was reset
 */
export function requestSectionReset() {
	const event = new CustomEvent('lamb:section-reset', { cancelable: true });
	if (!window.dispatchEvent(event)) return false;
	navReset.update((count) => count + 1);
	return true;
}
