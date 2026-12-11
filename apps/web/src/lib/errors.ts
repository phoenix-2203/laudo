/** Plain-language messages for Laudo's contract errors. */
const TEXT: Record<string, string> = {
  TermsAlreadyRegistered: 'This escrow already has terms. They cannot be changed.',
  TermsNotFound: 'This escrow has no Laudo terms yet.',
  NotSoleResolver: 'Laudo must be the only dispute resolver on this escrow. Recreate the escrow with Laudo as its single resolver.',
  EscrowAlreadyFunded: 'This escrow already holds funds.',
  InvalidPanel: 'The panel needs 1 to 9 different members.',
  InvalidQuorum: 'The quorum must be a majority of the panel.',
  InvalidWindow: 'Each window must be between 1 minute and 90 days.',
  InvalidSplit: 'A split must pay only the escrow’s parties and add up to 100%.',
  PanelMemberIsParty: 'Panel members cannot be a party, the platform, the admin, or Laudo itself.',
  EscrowNotDisputed: 'Nobody has disputed this escrow on Trustless Work yet.',
  CaseAlreadyOpen: 'A case is already open for this escrow.',
  CaseNotFound: 'No case is open for this escrow.',
  NotParty: 'Only the escrow’s parties can file evidence.',
  NotPanelMember: 'Only panel members can vote.',
  EvidenceWindowClosed: 'The evidence window has closed.',
  TooMuchEvidence: 'This case has reached its limit of 20 filings.',
  VotingNotOpen: 'Voting opens when the evidence window closes.',
  VotingClosed: 'The voting window has closed.',
  AlreadyVoted: 'You have already voted on this case.',
  QuorumNotReached: 'Not enough matching votes yet, and voting is still open.',
  AlreadyExecuted: 'This case has already been settled.',
  NothingToDistribute: 'The escrow holds nothing to pay out.',
}

export function explain(e: unknown): string {
  const raw = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e)
  for (const [k, v] of Object.entries(TEXT)) if (raw.includes(k)) return v
  if (/User declined|rejected/i.test(raw)) return 'You declined the request in your wallet.'
  if (/not installed/i.test(raw)) return raw
  return `The network refused the transaction: ${raw.slice(0, 180)}`
}
