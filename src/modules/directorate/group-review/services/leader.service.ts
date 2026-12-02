import { rpc } from '@/lib/supabase'

/** A member of a leaderless group who could be appointed its leader. */
export interface LeaderCandidate {
  profileId: string
  fullName: string
  phone: string
  chapterName?: string
  leadsOtherGroup: boolean
}

interface CandidateRow {
  profile_id: string
  full_name: string | null
  phone: string | null
  chapter_name: string | null
  leads_other_group: boolean
}

/** Up to 20 of the group's members who joined in the app (super admin only). */
export async function searchLeaderCandidates(groupId: string, search: string): Promise<LeaderCandidate[]> {
  const result = await rpc<{ rows: CandidateRow[] }>('get_admin_sg_leader_candidates', {
    p_group_id: groupId, p_search: search.trim() || null,
  })
  return result.rows.map((row) => ({
    profileId: row.profile_id,
    fullName: row.full_name ?? 'No name',
    phone: row.phone ?? '',
    chapterName: row.chapter_name ?? undefined,
    leadsOtherGroup: row.leads_other_group,
  }))
}

/** Makes the member the group's leader; they get an in-app notice. */
export function appointLeader(groupId: string, profileId: string, title: string) {
  return rpc('appoint_sg_group_leader', { p_group_id: groupId, p_profile_id: profileId, p_title: title.trim() || null })
}
