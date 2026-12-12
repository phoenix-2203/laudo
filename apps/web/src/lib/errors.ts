/** Plain-language messages for Laudo's contract errors, by name and by code. */
const NAMES = [
  '', 'TermsAlreadyRegistered', 'TermsNotFound', 'NotSoleResolver', 'EscrowAlreadyFunded', 'InvalidPanel', 'InvalidQuorum',
  'InvalidWindow', 'InvalidSplit', 'PanelMemberIsParty', 'EscrowNotDisputed', 'CaseAlreadyOpen', 'CaseNotFound', 'NotParty',
  'NotPanelMember', 'EvidenceWindowClosed', 'TooMuchEvidence', 'VotingNotOpen', 'VotingClosed', 'AlreadyVoted',
  'QuorumNotReached', 'AlreadyExecuted', 'NothingToDistribute', 'TextTooLong', 'TooManyParties', 'NotClientOrProvider',
  'OfferAlreadySealed', 'OffersNotSealed', 'OfferDoesNotMatchSeal', 'InvalidMilestone', 'NothingHeld', 'CannotReceiveYet',
  'OfferAlreadyRevealed',
] as const

const TEXT: Record<string, string> = {
  TermsAlreadyRegistered: 'This escrow already has terms. They can’t be changed.',
  TermsNotFound: 'This escrow has no Laudo terms yet.',
  NotSoleResolver: 'Laudo must be the only dispute resolver on this escrow.',
  InvalidPanel: 'The panel needs 1 to 9 different members.',
  InvalidQuorum: 'The quorum must be a majority of the panel.',
  InvalidWindow: 'Each window must be between 1 minute and 90 days.',
  InvalidSplit: 'A split must pay only the escrow’s parties and add up to 100%.',
  PanelMemberIsParty: 'Panel members can’t be a party, the platform, the admin, or Laudo itself.',
  EscrowNotDisputed: 'Nobody has disputed this escrow on Trustless Work yet.',
  CaseAlreadyOpen: 'A case is already open for this escrow.',
  CaseNotFound: 'No case is open for this escrow.',
  NotParty: 'Only the escrow’s parties can file evidence.',
  NotPanelMember: 'Only panel members can vote.',
  EvidenceWindowClosed: 'The evidence window has closed.',
  TooMuchEvidence: 'Each party can file up to 5 pieces of evidence.',
  VotingNotOpen: 'Voting opens when the evidence window closes.',
  VotingClosed: 'The voting window has closed.',
  AlreadyVoted: 'You’ve already voted on this case.',
  QuorumNotReached: 'Not enough matching votes yet, and voting is still open.',
  AlreadyExecuted: 'This case has already been paid out.',
  NothingToDistribute: 'The escrow holds nothing to pay out.',
  TextTooLong: 'That link is too long. Keep it under 200 characters.',
  TooManyParties: 'Laudo handles escrows with up to 8 parties.',
  NotClientOrProvider: 'Only the client and the freelancer make offers.',
  OfferAlreadySealed: 'You’ve already sealed an offer this round.',
  OffersNotSealed: 'Both sides must seal before anyone reveals.',
  OfferDoesNotMatchSeal: 'That number or salt doesn’t match the sealed offer.',
  InvalidMilestone: 'This escrow has no milestone with that number.',
  NothingHeld: 'Laudo holds nothing for this address.',
  CannotReceiveYet: 'This address can’t receive the token yet. Add a trustline, then claim again.',
  OfferAlreadyRevealed: 'This offer is already revealed.',
}

export function errorName(raw: string): string | null {
  const m = raw.match(/Error\(Contract, #(\d+)\)/)
  if (m) return NAMES[Number(m[1])] ?? null
  return Object.keys(TEXT).find((k) => raw.includes(k)) ?? null
}

export function explain(e: unknown): string {
  const raw = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e)
  const name = errorName(raw)
  if (name && TEXT[name]) return TEXT[name]
  if (/User declined|rejected|NotAllowedError/i.test(raw)) return 'You declined the request.'
  if (/Error\(Auth/.test(raw)) return 'A required signature was missing or didn’t match.'
  return `The network refused the transaction: ${raw.slice(0, 180)}`
}
