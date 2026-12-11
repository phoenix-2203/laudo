/**
 * Sample case for viewing the interface without a network. Mirrors test c01
 * (2-of-3 verdict, 70/30). The interface labels it as sample data.
 */
import type { Case, Registration } from '@laudo/client'
import { Buffer } from 'buffer'
import type { EscrowView } from './stellar'

export const SAMPLE = {
  client: 'GAX4UM7KMEQKMIVZ7WJ4YAWNHN42OLVIENJ4DH4ESS2QY5SAYQCLRTW2',
  freelancer: 'GB4LXIF75QSC46ZUF5OVYR4O4TY5TOTXDMU2TWCOKWHPSC5PMDHS44BX',
  admin: 'GDBSNF4WNW7U5GMTK2WGZVLKE5N2KUD2YACSG7UFFYKZIOGNULDWRKU7',
  platform: 'GD5CXEXO35QE7UIFUF2AZ25SUWS3MUQRJEIKU6YV6I5OZIXRSPYUCRCW',
  panel: [
    'GA4WMZ7ZTKCFPHL4PMOS6BWBXUYA7XLROYBNQ7XKFR4DJB2PMTYRDTBH',
    'GDZ5QTQUBBT4I63SIHCS27XHEX6KP4F2IXUOC5KYT6YQOVTKW3SS3O7T',
    'GATDGQ6MVR7S3KJ5DW4O72WD5L3GZBKRGSDOGK4LI6YHRSVCTQXAC3AV',
  ],
  resolvers: [
    'GAFU7SLZY6S3CL3RCCTHVJXMGHLNHRFDMCR6SFAQVBUXFBX5V5NN2OKP',
    'GAXDUF3ELVY4KNLTWRYMS7A3D22LPQMAPL4IOLVKM5SWJBCKUHFQRUMM',
    'GBYDIHCX4UUWZ6TJPXEIVENYC7AMUCEVHKWCIUREAB3HQOHC4S66SOMH',
  ],
  laudo: 'CB6B5SB2UZXZHCQYUSEKHS26EAMLFIAWNX76TFGBGKLE3464IPBL6MD5',
  escrow: 'CAKCNBVSBY45HZHYVNWXHCYMU6VC2ZE64HOSSBGB7GKPW5TFUZ2G45CA',
  riskyEscrow: 'CBKCHXZHLNDN5PWCNGFXKBIZ2ILLSWSTD75RC7L7WLLWQSFVQNPPI6LA',
  usdc: 'CDHTGHV3NERJ6UY5JFE5GKSNKOEQUKH2QUGXQHNDN7ZMKQJIHA4JRQU6',
}

const AMOUNT = 1_000_0000000n
const S = SAMPLE

function escrow(id: string, resolvers: string[], disputed: boolean): EscrowView {
  return {
    id, title: 'Logo design', engagementId: 'logo-design-42', amount: AMOUNT, token: S.usdc,
    admin: S.admin, platform: S.platform, receiver: S.freelancer, approvers: [S.client],
    serviceProviders: [S.freelancer], resolvers, disputed, resolved: false, released: false,
    reason: disputed ? 'Logo not delivered' : '', version: 'v2',
  }
}

export function sampleCase(at: 'voting' | 'awarded') {
  const opened = Math.floor(Date.now() / 1000) - 4 * 86400
  const evidenceDeadline = opened + 3 * 86400
  const voteDeadline = evidenceDeadline + 4 * 86400
  const split = new Map([[S.freelancer, 7000], [S.client, 3000]])
  const registration: Registration = {
    parties: [S.client, S.freelancer],
    registered_at: BigInt(opened - 10 * 86400),
    token: S.usdc,
    terms: {
      panel: S.panel, quorum: 2, evidence_secs: BigInt(3 * 86400), vote_secs: BigInt(4 * 86400),
      default_split: new Map([[S.client, 10000], [S.freelancer, 0]]),
    },
  }
  const votes = [
    { member: S.panel[0], split, reason_uri: 'ipfs://bafy…reason-a', cast_at: BigInt(evidenceDeadline + 3600 * 5) },
    ...(at === 'awarded'
      ? [{ member: S.panel[2], split, reason_uri: 'ipfs://bafy…reason-c', cast_at: BigInt(evidenceDeadline + 3600 * 20) }]
      : []),
  ]
  const c: Case = {
    escrow: S.escrow, reason: 'Logo not delivered', opened_at: BigInt(opened),
    evidence_deadline: BigInt(evidenceDeadline), vote_deadline: BigInt(voteDeadline),
    evidence: [
      { party: S.client, uri: 'ipfs://bafy…client-brief.pdf', sha256: Buffer.alloc(32, 0x1a), filed_at: BigInt(opened + 7200) },
      { party: S.freelancer, uri: 'ipfs://bafy…drafts-v3.zip', sha256: Buffer.alloc(32, 0x2b), filed_at: BigInt(opened + 86400) },
    ],
    votes,
    outcome: at === 'awarded' ? { tag: 'PanelDecision', values: undefined } : { tag: 'Open', values: undefined },
    paid: at === 'awarded' ? new Map([[S.freelancer, 700_0000000n], [S.client, 300_0000000n]]) : new Map(),
  }
  return {
    escrow: escrow(S.escrow, [S.laudo], true),
    balance: at === 'awarded' ? 0n : AMOUNT,
    registration,
    case: c,
  }
}

export const sampleRiskyEscrow = () => escrow(S.riskyEscrow, S.resolvers, false)
