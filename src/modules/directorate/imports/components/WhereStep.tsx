import { FolderPlus, UsersRound } from 'lucide-react'

import { ChoiceList, ComboBox, Field, PlaceSelects, SelectInput, TextInput, WizardActions } from '@/components/shared'
import { COUNTRIES } from '@/lib/geo/places'
import { levelLabel } from '@/modules/groups'
import { useCategories } from '../../shared/hooks/use-lookups'
import type { NewImportFlow } from '../hooks/use-new-import'
import type { GroupPick } from '../services/imports.service'
import type { GroupLevel, ImportMode } from '../types'
import { plural } from '../utils/labels'

const LEVELS: GroupLevel[] = ['national', 'state', 'lga', 'ward', 'abroad']

/** Step 1: a new group from this file, or more members for one that exists. */
export function WhereStep({ flow }: { flow: NewImportFlow }) {
  const { mode, whereErrors: errors } = flow
  return (
    <section className="mt-6">
      <h1 className="h1">Import a support group</h1>
      <p className="muted mt-1">Bring in a whole member list from a CSV file. People without an account join on their own when they sign up with that phone number.</p>
      <div className="mt-5">
        <p className="label mb-2" id="import-mode-label">What should this file do?</p>
        <ChoiceList<ImportMode>
          name="import-mode" label="What should this file do?" value={mode ?? undefined} onChange={flow.chooseMode}
          options={[
            {
              value: 'existing_group',
              title: <span className="row gap-2"><UsersRound className="i shrink-0" aria-hidden />Add to an existing group</span>,
              description: 'The people in the file join a verified group you pick.',
            },
            {
              value: 'new_group',
              title: <span className="row gap-2"><FolderPlus className="i shrink-0" aria-hidden />Create a new group</span>,
              description: 'The file becomes a new verified group, led by someone in it.',
            },
          ]}
        />
        {errors.mode && <p className="error-text anim-shake" role="alert">{errors.mode}</p>}
      </div>
      {mode === 'existing_group' && <ExistingGroupFields flow={flow} />}
      {mode === 'new_group' && <NewGroupFields flow={flow} />}
      <WizardActions nextLabel="Next: choose the file" onNext={flow.next} />
    </section>
  )
}

function ExistingGroupFields({ flow }: { flow: NewImportFlow }) {
  const detail = (group: GroupPick) => [group.state ?? 'National', plural(Number(group.member_count) || 0, 'member')].join(' · ')
  const options = flow.groupOptions.map((group) => ({ id: group.id, label: group.name, detail: detail(group) }))
  const selected = flow.group ? { id: flow.group.id, label: flow.group.name, detail: detail(flow.group) } : null
  return (
    <div className="mt-5">
      <Field label="Which group?" htmlFor="import-group" error={flow.whereErrors.group} hint="Only verified groups can take members.">
        <ComboBox
          id="import-group" selected={selected} query={flow.groupQuery} onQueryChange={flow.setGroupQuery}
          options={options} loading={flow.groupsLoading} placeholder="Search by group or leader name"
          invalid={Boolean(flow.whereErrors.group)}
          onSelect={(option) => flow.chooseGroup(option ? flow.groupOptions.find((group) => group.id === option.id) ?? null : null)}
          emptyText={(query) => `No verified group matches "${query}".`}
        />
      </Field>
    </div>
  )
}

function NewGroupFields({ flow }: { flow: NewImportFlow }) {
  const { form, updateForm, whereErrors: errors } = flow
  const categories = useCategories()
  const placeDepth = form.level === 'state' ? 'state' : form.level === 'lga' ? 'lga' : 'ward'
  return (
    <div className="mt-5 stack">
      <Field label="Group name" htmlFor="new-group-name" error={errors.name}>
        <TextInput id="new-group-name" value={form.name} maxLength={120} autoComplete="off"
          aria-invalid={Boolean(errors.name)} onChange={(event) => updateForm({ name: event.target.value })} />
      </Field>
      <Field label="Category" htmlFor="new-group-category" error={errors.categoryId}>
        <SelectInput id="new-group-category" placeholder="Choose a category" value={form.categoryId}
          aria-invalid={Boolean(errors.categoryId)}
          options={categories.map((category) => ({ value: category.id, label: category.name }))}
          onChange={(event) => updateForm({ categoryId: event.target.value })} />
      </Field>
      <Field label="Where does it work?" htmlFor="new-group-level" error={errors.level}>
        <SelectInput id="new-group-level" placeholder="Choose where it works" value={form.level}
          aria-invalid={Boolean(errors.level)}
          options={LEVELS.map((level) => ({ value: level, label: levelLabel(level) }))}
          onChange={(event) => updateForm({ level: event.target.value as GroupLevel, state: '', lga: '', ward: '' })} />
      </Field>
      {['state', 'lga', 'ward'].includes(form.level) && (
        <PlaceSelects
          idPrefix="new-group" depth={placeDepth}
          value={{ state: form.state, lga: form.lga, ward: form.ward }}
          errors={{ state: errors.state, lga: errors.lga, ward: errors.ward }}
          onChange={(place) => updateForm(place)}
        />
      )}
      {form.level === 'abroad' && (
        <>
          <Field label="Country" htmlFor="new-group-country" error={errors.country}>
            <SelectInput id="new-group-country" placeholder="Choose a country" value={form.country}
              options={COUNTRIES} onChange={(event) => updateForm({ country: event.target.value })} />
          </Field>
          <Field label="City" htmlFor="new-group-city" error={errors.city}>
            <TextInput id="new-group-city" value={form.city} onChange={(event) => updateForm({ city: event.target.value })} />
          </Field>
        </>
      )}
      <Field label="Leader's title" htmlFor="new-group-title" optional hint="You can pick the leader from the file in step 3, or leave it for a super admin to appoint later.">
        <TextInput id="new-group-title" value={form.leaderTitle} maxLength={60} placeholder="For example, Chairman"
          onChange={(event) => updateForm({ leaderTitle: event.target.value })} />
      </Field>
    </div>
  )
}
