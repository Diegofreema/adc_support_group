import { Search, X } from 'lucide-react'

import { Button, Card, Field, Modal, SearchInput, TextInput } from '@/components/shared'
import type { AppointLeaderFlow } from '../hooks/use-appoint-leader'
import type { LeaderCandidate } from '../services/leader.service'

/** Super admin: search the group's members and make one of them its leader. */
export function AppointLeaderModal({ flow, groupName }: { flow: AppointLeaderFlow; groupName: string }) {
  return (
    <Modal
      open={flow.dialog.isOpen}
      onOpenChange={(open) => (open ? flow.dialog.open() : flow.close())}
      title="Appoint a leader"
      description={`Pick someone who has joined ${groupName} in the app. They leave the member list and get a notice that they now lead the group.`}
      actions={
        <>
          <Button onClick={flow.close}>Cancel</Button>
          <Button variant="primary" disabled={!flow.picked} loading={flow.isSaving} onClick={flow.submit}>Appoint leader</Button>
        </>
      }
    >
      {flow.picked ? <PickedCandidate flow={flow} /> : <CandidateSearch flow={flow} />}
      <Field label="Leader's title" htmlFor="appoint-title" optional hint="Leave empty to keep the title the group already has." className="mt-4">
        <TextInput id="appoint-title" value={flow.title} maxLength={60} placeholder="For example, Chairman"
          onChange={(event) => flow.setTitle(event.target.value)} />
      </Field>
    </Modal>
  )
}

function PickedCandidate({ flow }: { flow: AppointLeaderFlow }) {
  const person = flow.picked!
  return (
    <div className="flex items-center gap-3 p-3 rounded-[var(--r-sm)] bg-[var(--green-soft)] border border-[var(--green-line)] anim-pop">
      <div className="min-w-0 grow">
        <div className="bold truncate">{person.fullName}</div>
        <div className="small muted mono">{[person.phone, person.chapterName].filter(Boolean).join(' · ')}</div>
      </div>
      <Button size="sm" icon={X} onClick={() => flow.setPicked(null)}>Change</Button>
    </div>
  )
}

function CandidateSearch({ flow }: { flow: AppointLeaderFlow }) {
  return (
    <>
      <SearchInput value={flow.query} onChange={flow.setQuery} placeholder="Type a name or phone number" />
      <Card flush className="mt-2 max-h-72 overflow-y-auto">
        <ul aria-live="polite">
          {flow.searching && flow.candidates.length === 0 && <li className="small muted px-4 py-3">Searching members…</li>}
          {flow.searchFailed && <li className="small muted px-4 py-3">We couldn't load the members. Close this and try again.</li>}
          {!flow.searching && !flow.searchFailed && flow.candidates.length === 0 && (
            <li className="small muted px-4 py-3 flex items-center gap-2">
              <Search className="i i-sm" aria-hidden />
              {flow.query.trim() ? 'No member matches that.' : 'No one in this group has joined in the app yet.'}
            </li>
          )}
          {flow.candidates.map((person) => <CandidateRow key={person.profileId} person={person} onPick={() => flow.setPicked(person)} />)}
        </ul>
        {flow.candidates.length === 20 && <p className="small faint px-4 py-2 border-t border-[var(--line)]">Showing the first 20. Type more to narrow it down.</p>}
      </Card>
    </>
  )
}

function CandidateRow({ person, onPick }: { person: LeaderCandidate; onPick: () => void }) {
  return (
    <li className="[&+&]:border-t [&+&]:border-[var(--line)]">
      <button type="button" disabled={person.leadsOtherGroup}
        className="w-full text-left px-4 py-3 min-h-12 hover:bg-[var(--surface-3)] active:scale-[0.99] transition-transform disabled:opacity-60 disabled:hover:bg-transparent disabled:active:scale-100"
        onClick={onPick}>
        <span className="bold block truncate">{person.fullName}</span>
        <span className="small muted mono">{[person.phone, person.chapterName].filter(Boolean).join(' · ')}</span>
        {person.leadsOtherGroup && <span className="small muted block">Already leads another group</span>}
      </button>
    </li>
  )
}
