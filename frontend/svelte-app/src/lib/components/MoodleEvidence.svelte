<script>
    import { moodleResult } from '$lib/services/moodleService';
    import { locale } from 'svelte-i18n';
    import { base } from '$app/paths';
    import { Alert, Card, Icon, PageHeader, Spinner } from '$lib/ui';
    let { resultId } = $props();
    let data = $state(null);
    let error = $state('');
    function dateLabel(value) {
        return new Intl.DateTimeFormat($locale || 'en', {dateStyle:'medium',timeStyle:'short',
            timeZone:data?.snapshot.window.timezone || 'UTC'}).format(new Date(value));
    }
    $effect(() => {
        const id = resultId;
        let active = true;
        data = null; error = '';
        moodleResult(id).then(value => { if (active) data = value; })
            .catch(e => { if (active) error = e.message; });
        return () => { active = false; };
    });
    function link(discussionId, postId) {
        const url = new URL(data.base_url);
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
            || !Number.isInteger(discussionId) || !Number.isInteger(postId)) return '';
        url.pathname = url.pathname.replace(/\/$/, '') + '/mod/forum/discuss.php';
        url.search = `d=${discussionId}`; url.hash = `p${postId}`;
        return url.href;
    }
</script>

<PageHeader title="Forum activity" crumbs={[{ label: 'Moodle connection', href: `${base}/moodle` }]} />
{#if error}<Alert tone="danger">{error}</Alert>
{:else if !data}<p role="status" class="flex items-center justify-center gap-2 py-6 text-sm text-muted"><Spinner />Loading verified Moodle evidence…</p>
{:else}
    <section class="flex flex-col gap-5" data-aac-resource="moodle-result" data-aac-id={data.result_id} data-aac-tab="view">
        <aside class="flex flex-col gap-1.5 rounded-xl border px-5 py-4 text-sm {data.snapshot.coverage.complete ? 'border-line bg-surface text-ink' : 'border-warn/30 bg-warn-soft text-warn'}" aria-label="Coverage">
            <strong class="font-bold">{data.snapshot.coverage.complete ? 'Complete coverage' : 'Partial coverage'}</strong>
            <p class="tabular-nums">{data.snapshot.coverage.posts_found} posts found. {data.snapshot.coverage.courses.ok || 0} of {data.snapshot.coverage.requested_courses} requested courses fully checked.</p>
            <p>New posts from {dateLabel(data.snapshot.window.since)} to {dateLabel(data.snapshot.window.until)} (end excluded). {data.snapshot.window.timezone || 'UTC'}.</p>
            <p>Checked at {dateLabel(data.snapshot.completed_at)}. {data.snapshot.coverage.meaning}.</p>
            {#if data.snapshot.run}
                <p class="tabular-nums">{data.snapshot.coverage.discussions_checked || 0} discussions checked across this run.
                    {(data.snapshot.coverage.courses.failed || 0) + (data.snapshot.coverage.courses.partial || 0)} courses failed or partially checked;
                    {data.snapshot.coverage.courses.excluded || 0} excluded;
                    {data.snapshot.coverage.remaining_courses || 0} still to finish.</p>
                {#if data.snapshot.coverage.forums}
                    <p class="tabular-nums">{data.snapshot.coverage.forums.ok || 0} forums fully checked;
                        {(data.snapshot.coverage.forums.failed || 0) + (data.snapshot.coverage.forums.denied || 0) + (data.snapshot.coverage.forums.unsupported || 0) + (data.snapshot.coverage.forums.partial || 0)} failed, partially checked or unavailable.</p>
                {/if}
                {#if data.snapshot.run.can_continue}
                    <p><strong class="font-semibold">Check paused. Progress is saved.</strong> Ask LAMB LEGATUS to continue this check.</p>
                {:else if !data.snapshot.coverage.complete}
                    <p><strong class="font-semibold">Check finished with gaps.</strong> Review the course details below. Finishing does not mean every message was checked.</p>
                {:else}
                    <p><strong class="font-semibold">Check finished.</strong> These totals include all completed steps.</p>
                {/if}
                <p class="tabular-nums">Step {data.snapshot.run.step} of at most {data.snapshot.run.step_limit}.
                    {#if data.snapshot.window.observed_before}New posts must be earlier than {dateLabel(data.snapshot.window.observed_before)}.{/if}</p>
            {/if}
        </aside>
        <ul class="flex list-disc flex-col gap-1 pl-5 text-sm text-muted"><li>New posts only; edits to older posts are not included.</li>
            <li>Messages visible to your instructor account when checked. Moodle may have changed since.</li></ul>

        <Card title="Course coverage" padded={false}>
            <div class="border-t border-line">
                {#each data.snapshot.courses as course}
                    <details class="border-b border-line px-5 py-2.5 text-sm last:border-b-0">
                        <summary class="cursor-pointer font-medium text-ink">{course.name || course.id}: {course.status}</summary>
                        {#if course.reason}<p class="mt-2 text-muted">{course.reason}</p>{/if}
                        <ul class="mt-2 flex list-disc flex-col gap-1 pl-5 text-muted">{#each course.forums as forum}<li>{forum.name}: {forum.status}. {forum.posts_found} posts. {forum.reason || ''}</li>{/each}</ul>
                    </details>
                {/each}
            </div>
        </Card>

        <div class="flex flex-col gap-3">
            <div class="px-1">
                <h2 class="text-sm font-bold text-ink">Posts</h2>
                <p class="text-sm text-muted">Plain-text display. Open Moodle for original formatting, attachments and the complete thread.</p>
            </div>
            {#each data.snapshot.posts as post}
                <article class="flex flex-col gap-2 rounded-xl border border-line bg-surface px-5 py-4">
                    <div>
                        <h3 class="text-sm font-semibold text-ink [overflow-wrap:anywhere]">{post.subject_text}</h3>
                        <p class="text-xs text-muted tabular-nums">Course {post.course_id} · {dateLabel(post.timecreated * 1000)}</p>
                    </div>
                    <div class="text-sm whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">{post.message_text}</div>
                    <a class="inline-flex items-center gap-1 self-start text-sm font-semibold text-accent hover:underline" href={link(post.discussion_id, post.id)} target="_blank" rel="noopener noreferrer">Open post in Moodle<Icon name="external" size={14} /></a>
                </article>
            {:else}<p class="text-sm text-muted">No matching posts were retained. Check the coverage above before drawing conclusions.</p>{/each}
        </div>
        <small class="text-xs text-muted [overflow-wrap:anywhere]">Evidence <span class="font-mono">{data.result_id}</span>. Stored for up to 24 hours; older results may be evicted after 16 results (up to 4 recent runs; the latest recovery handle is retained).</small>
    </section>
{/if}
