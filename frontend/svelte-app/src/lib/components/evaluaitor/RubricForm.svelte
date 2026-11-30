<script>
 import { clearWorkspaceDirty } from '$lib/services/frontendManage';
  import { createEventDispatcher } from 'svelte';
  import { _, locale } from '$lib/i18n';
  import { createRubric, updateRubric } from '$lib/services/rubricService';
  import { Alert, Button, Card, Field, Icon, Spinner, inputClass } from '$lib/ui';

  const dispatch = createEventDispatcher();

  // Props
  let { rubric = null } = $props();

  // Form state
  let formState = $state(rubric ? 'edit' : 'create');
  let isSubmitting = $state(false);
  let error = $state('');
  let success = $state('');

  // Form fields
  let title = $state('');
  let description = $state('');
  let subject = $state('');
  let gradeLevel = $state('undefined');
  let scoringType = $state('points');
  let maxScore = $state(10);


  // Criteria management
  let criteria = $state([
    {
      id: 'criterion-1',
      name: 'Content Knowledge',
      description: 'Understanding of subject matter',
      weight: 40,
      levels: [
        { id: 'level-1-1', score: 4, label: 'Exemplary', description: 'Demonstrates comprehensive understanding' },
        { id: 'level-1-2', score: 3, label: 'Proficient', description: 'Demonstrates adequate understanding' },
        { id: 'level-1-3', score: 2, label: 'Developing', description: 'Demonstrates partial understanding' },
        { id: 'level-1-4', score: 1, label: 'Beginning', description: 'Demonstrates limited understanding' }
      ]
    }
  ]);

  // Initialize form with rubric data if editing
  $effect(() => {
    if (rubric && rubric.rubricData) {
      const data = rubric.rubricData;
      title = data.title || '';
      description = data.description || '';
      const metadata = data.metadata || {};
      subject = metadata.subject || '';
      gradeLevel = metadata.gradeLevel || '';
      scoringType = data.scoringType || 'points';
      maxScore = data.maxScore || 100;
      criteria = data.criteria || criteria;
    }
  });

  // Handle form submission
  async function handleSubmit(event) {
    event?.preventDefault();
    const submittedForm = event?.currentTarget;
    if (isSubmitting) return;

    isSubmitting = true;
    error = '';
    success = '';

    try {
      const rubricData = {
        title,
        description,
        metadata: {
          subject,
          gradeLevel,
          createdAt: new Date().toISOString(),
          modifiedAt: new Date().toISOString()
        },
        criteria,
        scoringType,
        maxScore
      };

      let result;
      if (formState === 'create') {
        result = await createRubric(rubricData);
      } else {
        // For edit, we need to include the rubricId
        rubricData.rubricId = rubric.rubricId;
        result = await updateRubric(rubric.rubricId, rubricData, rubric.owner_email);
      }

      clearWorkspaceDirty(submittedForm);
      success = $locale ? $_('rubrics.form.successMessage', { default: 'Rubric saved successfully!' }) : 'Rubric saved successfully!';

      // Dispatch success event
      dispatch('formSuccess', { rubricId: result.rubricId || result.id });

    } catch (err) {
      error = err.message || ($locale ? $_('rubrics.form.errorMessage', { default: 'Failed to save rubric' }) : 'Failed to save rubric');
    } finally {
      isSubmitting = false;
    }
  }


  // Criteria management
  function addCriterion() {
    const newId = `criterion-${criteria.length + 1}`;
    criteria = [...criteria, {
      id: newId,
      name: '',
      description: '',
      weight: 25,
      levels: [
        { id: `${newId}-1`, score: 4, label: 'Exemplary', description: '' },
        { id: `${newId}-2`, score: 3, label: 'Proficient', description: '' },
        { id: `${newId}-3`, score: 2, label: 'Developing', description: '' },
        { id: `${newId}-4`, score: 1, label: 'Beginning', description: '' }
      ]
    }];
  }

  function removeCriterion(index) {
    if (criteria.length > 1) {
      criteria = criteria.filter((_, i) => i !== index);
    }
  }

  function addLevel(criterionIndex) {
    const criterion = criteria[criterionIndex];
    const newLevelId = `${criterion.id}-${criterion.levels.length + 1}`;
    criterion.levels = [...criterion.levels, {
      id: newLevelId,
      score: Math.max(1, Math.min(...criterion.levels.map(l => l.score)) - 1),
      label: 'New Level',
      description: ''
    }];
    criteria = [...criteria]; // Trigger reactivity
  }

  function removeLevel(criterionIndex, levelIndex) {
    const criterion = criteria[criterionIndex];
    if (criterion.levels.length > 2) {
      criterion.levels = criterion.levels.filter((_, i) => i !== levelIndex);
      criteria = [...criteria]; // Trigger reactivity
    }
  }

  // Helper functions for max score and scoring type explanations
  function getMaxScoreHint(scoringType) {
    switch (scoringType) {
      case 'points':
        return $locale ? $_('rubrics.form.pointsHint', { default: 'Total possible points (e.g., 10, 20, 100)' }) : 'Total possible points (e.g., 10, 20, 100)';
      case 'percentage':
        return $locale ? $_('rubrics.form.percentageHint', { default: 'Always 100 for percentage scoring' }) : 'Always 100 for percentage scoring';
      case 'holistic':
        return $locale ? $_('rubrics.form.holisticHint', { default: 'Highest performance level (e.g., 4, 5, 6)' }) : 'Highest performance level (e.g., 4, 5, 6)';
      case 'single-point':
        return $locale ? $_('rubrics.form.singlePointHint', { default: 'Number of criteria (typically 3-6)' }) : 'Number of criteria (typically 3-6)';
      case 'checklist':
        return $locale ? $_('rubrics.form.checklistHint', { default: 'Number of checklist items' }) : 'Number of checklist items';
      default:
        return '10';
    }
  }

  function getScoringTypeExplanation(scoringType) {
    switch (scoringType) {
      case 'points':
        return $locale ? $_('rubrics.form.pointsExplanation', { default: 'Analytic scoring with points for each criterion' }) : 'Analytic scoring with points for each criterion';
      case 'percentage':
        return $locale ? $_('rubrics.form.percentageExplanation', { default: 'Scores expressed as percentages (0-100%)' }) : 'Scores expressed as percentages (0-100%)';
      case 'holistic':
        return $locale ? $_('rubrics.form.holisticExplanation', { default: 'Single overall score (e.g., 1-4 scale)' }) : 'Single overall score (e.g., 1-4 scale)';
      case 'single-point':
        return $locale ? $_('rubrics.form.singlePointExplanation', { default: 'Focus on meeting/not meeting expectations' }) : 'Focus on meeting/not meeting expectations';
      case 'checklist':
        return $locale ? $_('rubrics.form.checklistExplanation', { default: 'Simple present/absent or yes/no format' }) : 'Simple present/absent or yes/no format';
      default:
        return '';
    }
  }

  // Reactive logic to update max score when scoring type changes
  $effect(() => {
    if (scoringType === 'percentage') {
      maxScore = 100;
    } else if (scoringType === 'holistic') {
      maxScore = 4;
    } else if (scoringType === 'single-point') {
      maxScore = criteria.length || 3;
    } else if (scoringType === 'checklist') {
      maxScore = criteria.length || 5;
    } else if (scoringType === 'points') {
      if (maxScore === 100 || maxScore === 4) { // Reset from other types
        maxScore = 10;
      }
    }
  });

  /** @param {string} key @param {string} fallback */
  const t = (key, fallback) => ($locale ? $_(key, { default: fallback }) : fallback);
</script>

<form onsubmit={handleSubmit} class="flex w-full max-w-3xl flex-col gap-5">
  <Card title={t('rubrics.metadataForm.heading', 'Rubric Information')}>
    <div class="flex flex-col gap-4">
      <Field id="title" label={t('rubrics.form.title', 'Title')} required>
        <input
          type="text"
          id="title"
          bind:value={title}
          required
          class={inputClass}
          placeholder={t('rubrics.form.titlePlaceholder', 'e.g., Essay Writing Rubric')}
        />
      </Field>

      <Field id="description" label={t('rubrics.form.descriptionLabel', 'Description')}>
        <textarea
          id="description"
          bind:value={description}
          rows="3"
          class={inputClass}
          placeholder={t('rubrics.form.descriptionPlaceholder', 'Describe what this rubric assesses...')}
        ></textarea>
      </Field>

      <div class="grid gap-4 sm:grid-cols-2">
        <Field id="subject" label={t('rubrics.form.subject', 'Subject')}>
          <input
            type="text"
            id="subject"
            bind:value={subject}
            class={inputClass}
            placeholder={t('rubrics.form.subjectPlaceholder', 'e.g., Mathematics, English, Science')}
          />
        </Field>

        <Field id="gradeLevel" label={t('rubrics.form.gradeLevel', 'Grade Level')}>
          <select id="gradeLevel" bind:value={gradeLevel} class={inputClass}>
            <option value="undefined">{t('rubrics.form.gradeUndefined', 'Undefined')}</option>
            <option value="K-2">K-2</option>
            <option value="3-5">3-5</option>
            <option value="6-8">6-8</option>
            <option value="9-12">9-12</option>
            <option value="Higher Education">Higher Education</option>
          </select>
        </Field>

        <Field id="scoringType" label={t('rubrics.form.scoringType', 'Scoring Type')} help={getScoringTypeExplanation(scoringType)}>
          <select id="scoringType" bind:value={scoringType} class={inputClass}>
            <option value="points">Points</option>
            <option value="percentage">Percentage</option>
            <option value="holistic">Holistic</option>
            <option value="single-point">Single Point</option>
            <option value="checklist">Checklist</option>
          </select>
        </Field>

        <Field id="maxScore" label={t('rubrics.form.maxScore', 'Maximum Score')} help={getMaxScoreHint(scoringType)}>
          <input
            type="number"
            id="maxScore"
            bind:value={maxScore}
            min="1"
            max="1000"
            class="{inputClass} tabular-nums"
            placeholder={getMaxScoreHint(scoringType)}
          />
        </Field>
      </div>
    </div>
  </Card>

  <Card title={t('rubrics.form.criteria', 'Assessment Criteria')} padded={false}>
    {#snippet aside()}
      <Button size="sm" onclick={addCriterion}><Icon name="plus" size={14} />{t('rubrics.form.addCriterion', 'Add Criterion')}</Button>
    {/snippet}

    {#each criteria as criterion, criterionIndex}
      <div class="flex flex-col gap-4 border-t border-line px-5 py-4">
        <div class="flex items-center justify-between gap-3">
          <h3 class="text-sm font-semibold text-ink">{t('rubrics.form.criterion', 'Criterion')} {criterionIndex + 1}</h3>
          {#if criteria.length > 1}
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              onclick={() => removeCriterion(criterionIndex)}
              title={t('common.remove', 'Remove')}
              aria-label="{t('common.remove', 'Remove')}: {t('rubrics.form.criterion', 'Criterion')} {criterionIndex + 1}"
            >
              <Icon name="trash" size={15} />
            </Button>
          {/if}
        </div>

        <div class="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
          <Field id="criterion-name-{criterionIndex}" label={t('rubrics.form.criterionName', 'Name')}>
            <input
              id="criterion-name-{criterionIndex}"
              type="text"
              bind:value={criterion.name}
              class={inputClass}
              placeholder={t('rubrics.form.criterionNamePlaceholder', 'e.g., Content Knowledge')}
            />
          </Field>
          <Field id="criterion-weight-{criterionIndex}" label={t('rubrics.form.weight', 'Weight (%)')}>
            <input
              id="criterion-weight-{criterionIndex}"
              type="number"
              bind:value={criterion.weight}
              min="0"
              max="100"
              class="{inputClass} tabular-nums"
            />
          </Field>
        </div>

        <Field id="criterion-description-{criterionIndex}" label={t('rubrics.form.criterionDescription', 'Description')}>
          <textarea
            id="criterion-description-{criterionIndex}"
            bind:value={criterion.description}
            rows="2"
            class={inputClass}
            placeholder={t('rubrics.form.criterionDescriptionPlaceholder', 'Describe what this criterion assesses...')}
          ></textarea>
        </Field>

        <div class="flex flex-col gap-2">
          <div class="flex items-center justify-between gap-3">
            <h4 class="text-sm font-semibold text-ink">{t('rubrics.form.performanceLevels', 'Performance Levels')}</h4>
            <Button variant="ghost" size="sm" onclick={() => addLevel(criterionIndex)}>
              <Icon name="plus" size={14} />{t('rubrics.form.addLevel', 'Add Level')}
            </Button>
          </div>

          <ul class="flex flex-col gap-3">
            {#each criterion.levels as level, levelIndex}
              <li class="grid grid-cols-[4.5rem_minmax(0,1fr)_1.75rem] items-start gap-2 sm:grid-cols-[4.5rem_9rem_minmax(0,1fr)_1.75rem]">
                <input
                  type="number"
                  bind:value={level.score}
                  class="{inputClass} tabular-nums"
                  min="0"
                  aria-label={t('rubrics.form.levelScore', 'Score')}
                  title={t('rubrics.form.levelScore', 'Score')}
                />
                <input
                  type="text"
                  bind:value={level.label}
                  class={inputClass}
                  placeholder={t('rubrics.form.levelLabel', 'Label')}
                  aria-label={t('rubrics.form.levelLabel', 'Label')}
                />
                <textarea
                  bind:value={level.description}
                  rows="3"
                  class="{inputClass} order-last col-span-full sm:order-none sm:col-span-1"
                  placeholder={t('rubrics.form.levelDescription', 'Description')}
                  aria-label={t('rubrics.form.levelDescription', 'Description')}
                ></textarea>
                {#if criterion.levels.length > 2}
                  <Button
                    variant="ghost"
                    size="sm"
                    iconOnly
                    onclick={() => removeLevel(criterionIndex, levelIndex)}
                    title={t('common.remove', 'Remove')}
                    aria-label="{t('common.remove', 'Remove')}: {level.label}"
                  >
                    <Icon name="close" size={14} />
                  </Button>
                {/if}
              </li>
            {/each}
          </ul>
        </div>
      </div>
    {/each}
  </Card>

  {#if error}<Alert tone="danger">{error}</Alert>{/if}
  {#if success}<Alert tone="success">{success}</Alert>{/if}

  <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
    <Button onclick={() => history.back()}>{t('common.cancel', 'Cancel')}</Button>
    <Button variant="primary" type="submit" disabled={isSubmitting || !title.trim()}>
      {#if isSubmitting}
        <Spinner />{t('common.saving', 'Saving...')}
      {:else}
        {formState === 'create' ? t('common.create', 'Create Rubric') : t('common.save', 'Save Changes')}
      {/if}
    </Button>
  </div>
</form>
