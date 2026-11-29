import { useState } from 'react'

import { Button, Modal } from '@/components/shared'
import { NIGERIAN_STATES } from '@/lib/geo/places'
import { EMPTY_CHOICE, VotingAreaPicker, type VotingAreaChoice } from '@/modules/voting-area'
import type { MatchGroup } from '../types'
import { placeLine } from '../utils/labels'

/** The picker wants "Abia"; the INEC list says "ABIA". */
function pickerState(state: string | null): string {
  if (!state) return ''
  return NIGERIAN_STATES.find((name) => name.toUpperCase() === state.toUpperCase()) ?? ''
}

function startChoice(group: MatchGroup): VotingAreaChoice {
  const state = pickerState(group.resolved_state)
  if (!state) return EMPTY_CHOICE
  return { state, lga: group.resolved_lga ?? '', ward: group.resolved_ward ?? '', code: '' }
}

interface UnitSearchModalProps {
  group: MatchGroup | null
  onClose: () => void
  onPick: (code: string) => void
  busy?: boolean
}

/** Any unit on the INEC list, starting in the area the file named. */
export function UnitSearchModal({ group, onClose, onPick, busy }: UnitSearchModalProps) {
  return (
    <Modal
      open={Boolean(group)} onOpenChange={(open) => { if (!open) onClose() }}
      title="Pick the polling unit"
      description={group ? `For "${group.pu_name_raw ?? group.pu_code_raw ?? 'no unit typed'}" (${placeLine(group.ward_raw, group.lga_raw, group.state_raw) || 'no area typed'}).` : undefined}
    >
      {group && <PickerBody key={group.id} group={group} onPick={onPick} busy={busy} />}
    </Modal>
  )
}

function PickerBody({ group, onPick, busy }: { group: MatchGroup; onPick: (code: string) => void; busy?: boolean }) {
  const [choice, setChoice] = useState<VotingAreaChoice>(() => startChoice(group))
  return (
    <div className="stack">
      <VotingAreaPicker idPrefix={`fix-${group.id}`} value={choice} onChange={setChoice} />
      <Button variant="primary" size="lg" block disabled={!choice.code} loading={busy} onClick={() => onPick(choice.code)}>
        Use this unit for {group.row_count.toLocaleString()} {group.row_count === 1 ? 'row' : 'rows'}
      </Button>
    </div>
  )
}
