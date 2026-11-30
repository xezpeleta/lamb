<script>
  import { rubricStore } from '$lib/stores/rubricStore.svelte.js';
  import { _, locale } from '$lib/i18n';
  import { Card, Field, inputClass } from '$lib/ui';

  // Props
  let { isEditMode = false } = $props();

  // Local state for form inputs
  let title = $state('');
  let description = $state('');
  let scoringType = $state('points');
  let maxScore = $state(10);
  let subject = $state('');
  let gradeLevel = $state('');

  // Sync with store
  $effect(() => {
    if (rubricStore.rubric) {
      title = rubricStore.rubric.title || '';
      description = rubricStore.rubric.description || '';
      scoringType = rubricStore.rubric.scoringType || 'points';
      maxScore = rubricStore.rubric.maxScore || 10;
      subject = rubricStore.rubric.metadata?.subject || '';
      gradeLevel = rubricStore.rubric.metadata?.gradeLevel || '';
    }
  });

  // Handle input changes
  function handleTitleChange() {
    rubricStore.updateRubric({ title });
  }

  function handleDescriptionChange() {
    rubricStore.updateRubric({ description });
  }

  function handleSubjectChange() {
    rubricStore.updateMetadata({ subject });
  }

  function handleGradeLevelChange() {
    rubricStore.updateMetadata({ gradeLevel });
  }

  function handleScoringTypeChange() {
    rubricStore.updateRubric({ scoringType });
  }

  function handleMaxScoreChange() {
    rubricStore.updateRubric({ maxScore });
  }

  /** @param {string} key @param {string} fallback */
  const t = (key, fallback) => ($locale ? $_(key, { default: fallback }) : fallback);

  const scoringTypeLabels = $derived({
    points: t('rubrics.metadataForm.points', 'Points'),
    percentage: t('rubrics.metadataForm.percentage', 'Percentage'),
    holistic: t('rubrics.metadataForm.holistic', 'Holistic'),
    'single-point': t('rubrics.metadataForm.singlePoint', 'Single Point'),
    checklist: t('rubrics.metadataForm.checklist', 'Checklist')
  });
</script>

{#if isEditMode}
  <Card title={t('rubrics.metadataForm.heading', 'Rubric Information')} class="w-full max-w-3xl">
    <div class="flex flex-col gap-4">
      <Field id="title" label={t('rubrics.form.title', 'Title')} required>
        <input
          id="title"
          type="text"
          bind:value={title}
          oninput={handleTitleChange}
          placeholder={t('rubrics.metadataForm.titlePlaceholder', 'Enter rubric title')}
          class={inputClass}
          required
        />
      </Field>

      <Field id="description" label={t('rubrics.form.descriptionLabel', 'Description')} required>
        <textarea
          id="description"
          bind:value={description}
          oninput={handleDescriptionChange}
          rows="3"
          placeholder={t('rubrics.metadataForm.descriptionPlaceholder', 'Describe the purpose and context of this rubric')}
          class={inputClass}
          required
        ></textarea>
      </Field>

      <div class="grid gap-4 sm:grid-cols-2">
        <Field id="scoringType" label={t('rubrics.form.scoringType', 'Scoring Type')} required>
          <select id="scoringType" bind:value={scoringType} onchange={handleScoringTypeChange} class={inputClass}>
            <option value="points">{scoringTypeLabels.points}</option>
            <option value="percentage">{scoringTypeLabels.percentage}</option>
            <option value="holistic">{scoringTypeLabels.holistic}</option>
            <option value="single-point">{scoringTypeLabels['single-point']}</option>
            <option value="checklist">{scoringTypeLabels.checklist}</option>
          </select>
        </Field>

        <Field id="maxScore" label={t('rubrics.form.maxScore', 'Maximum Score')} required>
          <input
            id="maxScore"
            type="number"
            min="1"
            max="1000"
            bind:value={maxScore}
            oninput={handleMaxScoreChange}
            placeholder="10"
            class="{inputClass} tabular-nums"
          />
        </Field>

        <Field id="subject" label="{t('rubrics.form.subject', 'Subject')} ({t('rubrics.metadataForm.optional', 'optional')})">
          <input
            id="subject"
            type="text"
            bind:value={subject}
            oninput={handleSubjectChange}
            placeholder={t('rubrics.form.subjectPlaceholder', 'e.g., Mathematics, English, Science')}
            class={inputClass}
          />
        </Field>

        <Field id="gradeLevel" label="{t('rubrics.form.gradeLevel', 'Grade Level')} ({t('rubrics.metadataForm.optional', 'optional')})">
          <input
            id="gradeLevel"
            type="text"
            bind:value={gradeLevel}
            oninput={handleGradeLevelChange}
            placeholder={t('rubrics.metadataForm.gradeLevelPlaceholder', 'e.g., 6-8, 9-12, K-2, Adult Education')}
            class={inputClass}
          />
        </Field>
      </div>

    </div>
  </Card>
{:else}
  <!-- Reading: the title and description are in the page header; these are the remaining facts -->
  <dl class="grid grid-cols-2 gap-x-6 gap-y-3 rounded-xl border border-line bg-surface px-5 py-4 sm:grid-cols-4">
    <div class="min-w-0">
      <dt class="text-xs font-semibold text-muted">{t('rubrics.form.scoringType', 'Scoring Type')}</dt>
      <dd class="truncate text-sm text-ink">{scoringTypeLabels[/** @type {keyof typeof scoringTypeLabels} */ (scoringType)] || scoringType || scoringTypeLabels.points}</dd>
    </div>
    <div class="min-w-0">
      <dt class="text-xs font-semibold text-muted">{t('rubrics.form.maxScore', 'Maximum Score')}</dt>
      <dd class="text-sm text-ink tabular-nums">{maxScore || 10}</dd>
    </div>
    <div class="min-w-0">
      <dt class="text-xs font-semibold text-muted">{t('rubrics.form.subject', 'Subject')}</dt>
      <dd class="truncate text-sm text-ink" title={subject}>{subject || '—'}</dd>
    </div>
    <div class="min-w-0">
      <dt class="text-xs font-semibold text-muted">{t('rubrics.form.gradeLevel', 'Grade Level')}</dt>
      <dd class="truncate text-sm text-ink" title={gradeLevel}>{gradeLevel || '—'}</dd>
    </div>
  </dl>
{/if}
