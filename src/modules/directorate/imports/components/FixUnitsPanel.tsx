import { ArrowRight, Check, CheckCheck, MapPin, Search } from 'lucide-react'
import { useState } from 'react'

import { Banner, Button, Card, Checkbox, EmptyState, ErrorState, Segmented, SkeletonRegion, SkeletonTable } from '@/components/shared'
import { useMatchGroups, useResolveUnits } from '../hooks/use-imports'
import type { ImportState, MatchGroup, UnitSuggestion } from '../types'
import { displayName, placeLine, plural, samePlace } from '../utils/labels'
import { UnitSearchModal } from './UnitSearchModal'

type Level = 'suggested' | 'unmatched'
const PAGE = 50

function typed(group: MatchGroup): string {
  if (group.pu_name_raw) return displayName(group.pu_name_raw)
  return group.pu_code_raw ? `Code ${group.pu_code_raw}` : 'No unit typed'
}

function typedArea(group: MatchGroup): string {
  return placeLine(group.ward_raw, group.lga_raw, group.state_raw) || 'No area typed'
}

/** The area we matched, only when it differs from what was typed. */
function matchedArea(group: MatchGroup): string | null {
  if (!group.resolved_ward && !group.resolved_lga) return null
  const matched = placeLine(group.resolved_ward, group.resolved_lga, group.resolved_state)
  return samePlace(matched, typedArea(group)) ? null : matched
}

/** "10", or "4 of 10" when some already have a unit. */
function rowsLeft(group: MatchGroup): string {
  return group.open_count === group.row_count
    ? group.row_count.toLocaleString()
    : `${group.open_count.toLocaleString()} of ${group.row_count.toLocaleString()}`
}

/**
 * Rows grouped by the same typed spelling: one choice fixes them all and is
 * remembered for later imports (AC-8). Desktop: table with bulk confirm for
 * strong matches (AC-9). Phone: one card at a time with big buttons.
 */
export function FixUnitsPanel({ imp }: { imp: ImportState }) {
  const [level, setLevel] = useState<Level>(imp.n_suggested > 0 ? 'suggested' : 'unmatched')
  const [offset, setOffset] = useState(0)
  const [remember, setRemember] = useState(true)
  const [searching, setSearching] = useState<MatchGroup | null>(null)
  const query = useMatchGroups(imp.id, level, offset)
  const resolve = useResolveUnits(imp.id)
  const rows = query.data?.rows ?? []
  const total = query.data?.total ?? 0

  const changeLevel = (next: Level) => {
    setLevel(next)
    setOffset(0)
  }

  const pick = async (groupIds: string[], puCode: string | null) => {
    await resolve.mutateAsync({ groupIds, puCode, remember })
    setSearching(null)
    void query.refetch()
  }

  return (
    <section>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:w-[22rem] [&_button]:whitespace-nowrap">
          <Segmented<Level>
            label="Which rows" value={level} onChange={changeLevel}
            options={[
              { value: 'suggested', label: `Check these · ${imp.n_suggested.toLocaleString()}` },
              { value: 'unmatched', label: `Needs a unit · ${imp.n_unmatched.toLocaleString()}` },
            ]}
          />
        </div>
        <Checkbox checked={remember} onChange={(event) => setRemember(event.target.checked)}>Remember for future imports</Checkbox>
      </div>
      <p className="small muted mt-3">
        {level === 'suggested'
          ? 'We found close matches. Pick the right unit; it applies to every row with that spelling.'
          : 'Nothing on the INEC list was close. Search for the unit; it applies to every row with that spelling.'}
      </p>

      <div className="mt-4">
        {query.isLoading ? <SkeletonRegion label="Loading spellings"><SkeletonTable /></SkeletonRegion>
          : query.error ? <ErrorState title="Couldn't load the spellings" error={query.error} onRetry={() => void query.refetch()} />
          : rows.length === 0 ? <EmptyState icon={CheckCheck} title="Nothing left to fix here" description="Every spelling in this list has a unit." />
          : (
            <>
              <div className="hidden md:block"><GroupTable rows={rows} busy={resolve.isPending} onPick={pick} onSearch={setSearching} /></div>
              <div className="md:hidden"><GroupCards key={`${level}-${offset}`} rows={rows} total={total} offset={offset} busy={resolve.isPending} onPick={pick} onSearch={setSearching} /></div>
              {total > PAGE && (
                <div className="flex items-center justify-between gap-3 mt-4">
                  <Button size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(offset - PAGE, 0))}>Previous</Button>
                  <span className="small muted num text-center">Spellings {offset + 1} to {Math.min(offset + PAGE, total)} of {total.toLocaleString()}</span>
                  <Button size="sm" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>Next</Button>
                </div>
              )}
            </>
          )}
      </div>
      <UnitSearchModal group={searching} busy={resolve.isPending} onClose={() => setSearching(null)} onPick={(code) => void pick([searching!.id], code)} />
    </section>
  )
}

interface ListProps {
  rows: MatchGroup[]
  busy: boolean
  onPick: (groupIds: string[], puCode: string | null) => Promise<void>
  onSearch: (group: MatchGroup) => void
}

/** One suggestion as a clear, full width choice: unit name, then where it is. */
function SuggestionButton({ s, busy, strong, onClick, large }: { s: UnitSuggestion; busy: boolean; strong?: boolean; onClick: () => void; large?: boolean }) {
  return (
    <Button
      block size={large ? 'lg' : 'sm'} variant={strong ? 'primary' : 'secondary'} icon={Check} disabled={busy} onClick={onClick}
      className="!justify-start !h-auto !py-2 text-left"
      aria-label={`Use ${displayName(s.name)}, ${displayName(s.ward)}, ${displayName(s.lga)}`}
    >
      <span className="min-w-0 grow">
        <span className="block truncate">{displayName(s.name)}</span>
        <span className={`block small truncate font-normal ${strong ? 'opacity-85' : 'muted'}`}>{placeLine(s.ward, s.lga)}</span>
      </span>
    </Button>
  )
}

function GroupTable({ rows, busy, onPick, onSearch }: ListProps) {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const strong = rows.filter((row) => row.strong)
  const toggle = (id: string) => setSelected((current) => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  const selectedRows = strong.filter((row) => selected.has(row.id))
  const selectedCount = selectedRows.reduce((sum, row) => sum + row.open_count, 0)
  return (
    <Card flush>
      {strong.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--line)] bg-[var(--surface-3)]">
          <Checkbox
            checked={selectedRows.length === strong.length}
            onChange={(event) => setSelected(event.target.checked ? new Set(strong.map((row) => row.id)) : new Set())}
          >
            Select the {plural(strong.length, 'strong match', 'strong matches')} on this page
          </Checkbox>
          <Button variant="primary" size="sm" icon={CheckCheck} disabled={selectedRows.length === 0} loading={busy}
            onClick={() => { void onPick(selectedRows.map((row) => row.id), null).then(() => setSelected(new Set())) }}>
            {selectedRows.length ? `Use the top match for ${plural(selectedCount, 'row')}` : 'Use the top match'}
          </Button>
        </div>
      )}
      <div className="table-scroll">
        <table className="table table-fixed [&_td]:align-top">
          <colgroup>
            <col className="w-12" />
            <col className="w-[34%]" />
            <col className="w-20" />
            <col />
            <col className="w-28" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Select</span></th>
              <th scope="col">In the file</th>
              <th scope="col" className="t-right">Rows</th>
              <th scope="col">Pick the unit</th>
              <th scope="col"><span className="sr-only">Other unit</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const matched = matchedArea(row)
              return (
                <tr key={row.id}>
                  <td className="!pr-0">
                    {row.strong && (
                      <input type="checkbox" className="size-5 mt-0.5 accent-[var(--green)]" aria-label={`Select ${typed(row)}`}
                        checked={selected.has(row.id)} onChange={() => toggle(row.id)} />
                    )}
                  </td>
                  <td>
                    <div className="bold truncate" title={row.pu_name_raw ?? undefined}>{typed(row)}</div>
                    <div className="small muted truncate">{typedArea(row)}</div>
                    {matched && <div className="small faint truncate">Matched to {matched}</div>}
                    {row.strong && <span className="chip chip-verified mt-1">Strong match</span>}
                  </td>
                  <td className="t-right num">{rowsLeft(row)}</td>
                  <td>
                    {row.suggestions.length ? (
                      <div className="flex flex-col gap-1.5">
                        {row.suggestions.map((s, index) => (
                          <SuggestionButton key={s.code} s={s} busy={busy} strong={index === 0 && row.strong} onClick={() => void onPick([row.id], s.code)} />
                        ))}
                      </div>
                    ) : <span className="small muted">No close match</span>}
                  </td>
                  <td>
                    <Button size="sm" variant="ghost" icon={Search} className="w-full" onClick={() => onSearch(row)}>Search</Button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

/** Phone: one spelling at a time, big tap targets, Skip at the bottom (Fitts). */
function GroupCards({ rows, total, offset, busy, onPick, onSearch }: ListProps & { total: number; offset: number }) {
  const [index, setIndex] = useState(0)
  const row = rows[Math.min(index, rows.length - 1)]
  if (!row) return null
  const matched = matchedArea(row)
  const next = () => setIndex((current) => Math.min(current + 1, rows.length - 1))
  return (
    <Card className="anim-rise" key={row.id}>
      <div className="flex items-center justify-between gap-3">
        <span className="small faint num">Spelling {offset + index + 1} of {total.toLocaleString()}</span>
        <span className="small bold num">{rowsLeft(row)} {row.open_count === 1 ? 'row' : 'rows'}</span>
      </div>
      <h3 className="h3 mt-2 break-words">{typed(row)}</h3>
      <p className="small muted flex items-start gap-1.5 mt-0.5">
        <MapPin className="i i-sm shrink-0 mt-0.5" aria-hidden /><span>{typedArea(row)}</span>
      </p>
      {matched && <p className="small faint mt-1">Matched to {matched}</p>}
      <div className="flex flex-col gap-2 mt-4">
        {row.suggestions.map((s, i) => (
          <SuggestionButton key={s.code} s={s} busy={busy} strong={i === 0 && row.strong} large onClick={() => void onPick([row.id], s.code)} />
        ))}
        {row.suggestions.length === 0 && <Banner tone="info">No close matches. Search for the unit.</Banner>}
        <Button block size="lg" variant="ghost" icon={Search} onClick={() => onSearch(row)}>Search for another unit</Button>
      </div>
      {index < rows.length - 1 && (
        <div className="mt-3 pt-3 border-t border-[var(--line)]">
          <Button block variant="ghost" iconEnd={ArrowRight} onClick={next}>Skip this one</Button>
        </div>
      )}
    </Card>
  )
}
