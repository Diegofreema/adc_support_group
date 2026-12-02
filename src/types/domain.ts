/** Shared domain types used across modules. Module-only types live in modules/<name>/types. */

export type Role = 'member' | 'leader' | 'directorate'
export type MemberRole = 'leader' | 'executive' | 'coordinator' | 'member'
export type JoinedVia = 'link' | 'excel' | 'manual'
/** What someone may do in their group: title defaults plus the leader's ticks. A leader holds all five. */
export type Power = 'members' | 'approvals' | 'money' | 'messages' | 'events'

export type GroupStatus = 'pending' | 'verified' | 'rejected' | 'suspended'
export type GroupLevel = 'national' | 'state' | 'lga' | 'ward' | 'abroad'
export type ActivityStatus = 'pending' | 'approved' | 'rejected'
export type PaymentStatus = 'paid' | 'checking' | 'failed' | 'rejected'
export type PaymentMethod = 'funz' | 'transfer' | 'cash'
export type CauseStatus = 'open' | 'closed'

/** Any status shown with a StatusChip. */
export type Status = GroupStatus | ActivityStatus | PaymentStatus | CauseStatus

export interface Place {
  state?: string
  lga?: string
  ward?: string
  country?: string
  city?: string
}

export interface User {
  id: string
  fullName: string
  phone: string
  email?: string
  role: Role
  /** Group currently being worked on (leaders, members). */
  activeGroupId?: string
  activeGroupName?: string
  /** Status of that group; only a verified group can invite, pay, message or record. */
  activeGroupStatus?: GroupStatus
  title?: string
  /** Powers in the active group (empty for plain members and the Directorate). */
  powers: Power[]
  /** Coordinators: the one chapter their powers cover. */
  powerChapterId?: string
  /** Members: the chapter they belong to (none means the whole group). */
  chapterName?: string
  /** Directorate: a state admin sees one state and none of the national settings. */
  stateAdmin?: boolean
  /** Directorate: only a super admin can appoint a leader to a leaderless group. */
  superAdmin?: boolean
  /** Not staff and no polling unit yet: the voting-area step comes before anything else. */
  needsVotingArea?: boolean
}

export interface Group extends Place {
  id: string
  name: string
  category: string
  level: GroupLevel
  status: GroupStatus
  memberCount: number
  memberGrowth: number
  chapterCount: number
  activityCount: number
  amountGiven: number
  /** Empty for a group imported without a leader; a super admin appoints one later. */
  leaderProfileId?: string
  leaderName: string
  leaderPhone: string
  cacNumber?: string
  /** The group photo the leader uploaded when registering. */
  photoUrl?: string
  about?: string
  /** A new name the leader asked for, waiting for the Directorate. */
  pendingName?: string
  joinCode: string
  submittedAt: string
  possibleDuplicateOf?: string
  rejectionReason?: string
}

export interface Chapter extends Place {
  id: string
  groupId: string
  name: string
  level: Exclude<GroupLevel, 'national'>
  coordinatorName: string
  coordinatorPhone: string
  memberCount: number
  memberGrowth: number
  activityCount: number
  amountGiven: number
  joinCode: string
}

export interface Member extends Place {
  id: string
  fullName: string
  phone: string
  email?: string
  role: MemberRole
  title?: string
  chapterId?: string
  chapterName?: string
  joinedVia: JoinedVia
  joinedAt: string
}

export interface Activity extends Place {
  id: string
  groupId: string
  groupName: string
  chapterName?: string
  type: string
  title: string
  date: string
  peopleReached: number
  photoTones: PhotoTone[]
  /** Public URLs of uploaded photos. When set, shown instead of photoTones. */
  photoUrls?: string[]
  /** Activity type name from the backend (the type slug is `type`). */
  typeName?: string
  chapterId?: string
  /** Profile id of whoever recorded it. */
  loggedById?: string
  videoUrl?: string
  note?: string
  status: ActivityStatus
  loggedBy: string
  approvedBy?: string
  checkedByDirectorate?: boolean
  rejectionReason?: string
  paymentId?: string
}

export type PaymentPurpose =
  | { kind: 'cause'; causeId: string; causeTitle: string }
  | { kind: 'general'; purpose: string; note?: string }

export interface Payment {
  id: string
  groupId: string
  groupName: string
  chapterName?: string
  purpose: PaymentPurpose
  amount: number
  method: PaymentMethod
  status: PaymentStatus
  date: string
  reference: string
  payerName: string
  activityId?: string
  activityTitle?: string
  rejectionReason?: string
}

export interface Cause {
  id: string
  title: string
  description?: string
  target: number
  raised: number
  deadline: string
  groupsCount: number
  status: CauseStatus
  visibleTo: string
}

/** Placeholder photo colours until real uploads exist. */
export type PhotoTone = 1 | 2 | 3 | 4 | 5 | 6
