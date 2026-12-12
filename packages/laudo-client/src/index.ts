import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}





export interface Case {
  client: string;
  escrow: string;
  evidence_deadline: u64;
  /**
 * Net amount Laudo holds for recipients who could not receive at payout.
 */
held: Map<string, i128>;
  /**
 * Milestone index for multi-release escrows; 0 for single-release.
 */
milestone: u32;
  opened_at: u64;
  outcome: Outcome;
  /**
 * Gross amount assigned to each address when the case closed.
 */
paid: Map<string, i128>;
  /**
 * The receiver of the disputed money (escrow receiver or milestone receiver).
 */
provider: string;
  vote_deadline: u64;
}


export interface Vote {
  cast_at: u64;
  member: string;
  reason_uri: string;
  split: Map<string, u32>;
}

export const Errors = {
  1: {message:"TermsAlreadyRegistered"},
  2: {message:"TermsNotFound"},
  3: {message:"NotSoleResolver"},
  /**
   * Retired: every party now signs the terms, funded or not.
   */
  4: {message:"EscrowAlreadyFunded"},
  5: {message:"InvalidPanel"},
  6: {message:"InvalidQuorum"},
  7: {message:"InvalidWindow"},
  8: {message:"InvalidSplit"},
  9: {message:"PanelMemberIsParty"},
  10: {message:"EscrowNotDisputed"},
  11: {message:"CaseAlreadyOpen"},
  12: {message:"CaseNotFound"},
  13: {message:"NotParty"},
  14: {message:"NotPanelMember"},
  15: {message:"EvidenceWindowClosed"},
  16: {message:"TooMuchEvidence"},
  17: {message:"VotingNotOpen"},
  18: {message:"VotingClosed"},
  19: {message:"AlreadyVoted"},
  20: {message:"QuorumNotReached"},
  21: {message:"AlreadyExecuted"},
  22: {message:"NothingToDistribute"},
  23: {message:"TextTooLong"},
  24: {message:"TooManyParties"},
  25: {message:"NotClientOrProvider"},
  26: {message:"OfferAlreadySealed"},
  27: {message:"OffersNotSealed"},
  28: {message:"OfferDoesNotMatchSeal"},
  29: {message:"InvalidMilestone"},
  30: {message:"NothingHeld"},
  31: {message:"CannotReceiveYet"},
  32: {message:"OfferAlreadyRevealed"}
}


/**
 * Rules fixed before any dispute. Splits are in basis points over the parties.
 */
export interface Terms {
  default_split: Map<string, u32>;
  evidence_secs: u64;
  kind: EscrowKind;
  panel: Array<string>;
  quorum: u32;
  vote_secs: u64;
}


/**
 * One round of sealed offers. A number is the provider's share in basis points:
 * the client's is the most it will give, the provider's the least it will take.
 */
export interface Offers {
  client_bps: Option<u32>;
  client_seal: Option<Buffer>;
  provider_bps: Option<u32>;
  provider_seal: Option<Buffer>;
  round: u32;
}

export type Outcome = {tag: "Open", values: void} | {tag: "Settled", values: void} | {tag: "PanelDecision", values: void} | {tag: "DefaultApplied", values: void};



export interface Evidence {
  filed_at: u64;
  party: string;
  sha256: Buffer;
  uri: string;
}



/**
 * Which Trustless Work escrow build the escrow runs. The builds share their
 * data types; they differ in how a dispute is resolved.
 */
export type EscrowKind = {tag: "SingleMain", values: void} | {tag: "SingleDevelop", values: void} | {tag: "MultiMain", values: void} | {tag: "MultiDevelop", values: void};





export interface Registration {
  /**
 * The first approver: the side that pays. Seals the client's offer.
 */
client: string;
  /**
 * Everyone who may file evidence or be paid: approvers, service providers, receivers.
 */
parties: Array<string>;
  registered_at: u64;
  terms: Terms;
  token: string;
}



export interface Client {
  /**
   * Construct and simulate a vote transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * A panel member votes once for a split, after evidence closes and before voting closes.
   */
  vote: ({escrow, milestone, member, split, reason_uri}: {escrow: string, milestone: u32, member: string, split: Map<string, u32>, reason_uri: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a claim transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Pay out a share Laudo held because its recipient could not receive at
   * payout time. Anyone may call once the recipient can receive.
   */
  claim: ({escrow, milestone, to}: {escrow: string, milestone: u32, to: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a tw_fee transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  tw_fee: (options?: MethodOptions) => Promise<AssembledTransaction<string>>

  /**
   * Construct and simulate a execute transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Settle the case. Anyone may call. Pays the split a quorum voted for, or
   * the default split once voting has closed without a quorum.
   */
  execute: ({escrow, milestone}: {escrow: string, milestone: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Map<string, i128>>>>

  /**
   * Construct and simulate a get_case transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_case: ({escrow, milestone}: {escrow: string, milestone: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Case>>>

  /**
   * Construct and simulate a register transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Register dispute terms for an escrow. Laudo must be its one and only
   * dispute resolver. The escrow's admin and every party must sign, so
   * nobody has a panel imposed on them. Terms are immutable.
   */
  register: ({escrow, terms}: {escrow: string, terms: Terms}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a get_votes transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_votes: ({escrow, milestone}: {escrow: string, milestone: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Array<Vote>>>

  /**
   * Construct and simulate a open_case transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Open a case once Trustless Work shows the escrow (or the milestone) in
   * dispute. Anyone may call. `milestone` is 0 for single-release escrows.
   */
  open_case: ({escrow, milestone}: {escrow: string, milestone: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Case>>>

  /**
   * Construct and simulate a get_offers transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_offers: ({escrow, milestone}: {escrow: string, milestone: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Offers>>

  /**
   * Construct and simulate a offer_seal transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The seal a party should submit for `bps` in `round` with `salt`.
   */
  offer_seal: ({round, bps, salt}: {round: u32, bps: u32, salt: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Buffer>>

  /**
   * Construct and simulate a seal_offer transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Seal an offer: `seal = sha256(round || bps || salt)`, where `bps` is the
   * provider's share. Only the case's client and provider may seal.
   */
  seal_offer: ({escrow, milestone, party, seal}: {escrow: string, milestone: u32, party: string, seal: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a get_evidence transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * All evidence filed in a case, party by party.
   */
  get_evidence: ({escrow, milestone}: {escrow: string, milestone: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Array<Evidence>>>>

  /**
   * Construct and simulate a reveal_offer transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Reveal a sealed offer once both sides have sealed. When both are
   * revealed and the client's number reaches the provider's, the case
   * settles at the midpoint and is paid now. Otherwise a new round starts.
   */
  reveal_offer: ({escrow, milestone, party, bps, salt}: {escrow: string, milestone: u32, party: string, bps: u32, salt: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Outcome>>>

  /**
   * Construct and simulate a file_evidence transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * A party files evidence (where it lives and its SHA-256) during the evidence window.
   */
  file_evidence: ({escrow, milestone, party, uri, sha256}: {escrow: string, milestone: u32, party: string, uri: string, sha256: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a get_registration transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_registration: ({escrow}: {escrow: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Registration>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
        /** Constructor/Initialization Args for the contract's `__constructor` method */
        {tw_fee}: {tw_fee: string},
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy({tw_fee}, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAAAQAAAAAAAAAAAAAABENhc2UAAAAKAAAAAAAAAAZjbGllbnQAAAAAABMAAAAAAAAABmVzY3JvdwAAAAAAEwAAAAAAAAARZXZpZGVuY2VfZGVhZGxpbmUAAAAAAAAGAAAARk5ldCBhbW91bnQgTGF1ZG8gaG9sZHMgZm9yIHJlY2lwaWVudHMgd2hvIGNvdWxkIG5vdCByZWNlaXZlIGF0IHBheW91dC4AAAAAAARoZWxkAAAD7AAAABMAAAALAAAAQE1pbGVzdG9uZSBpbmRleCBmb3IgbXVsdGktcmVsZWFzZSBlc2Nyb3dzOyAwIGZvciBzaW5nbGUtcmVsZWFzZS4AAAAJbWlsZXN0b25lAAAAAAAABAAAAAAAAAAJb3BlbmVkX2F0AAAAAAAABgAAAAAAAAAHb3V0Y29tZQAAAAfQAAAAB091dGNvbWUAAAAAO0dyb3NzIGFtb3VudCBhc3NpZ25lZCB0byBlYWNoIGFkZHJlc3Mgd2hlbiB0aGUgY2FzZSBjbG9zZWQuAAAAAARwYWlkAAAD7AAAABMAAAALAAAAS1RoZSByZWNlaXZlciBvZiB0aGUgZGlzcHV0ZWQgbW9uZXkgKGVzY3JvdyByZWNlaXZlciBvciBtaWxlc3RvbmUgcmVjZWl2ZXIpLgAAAAAIcHJvdmlkZXIAAAATAAAAAAAAAA12b3RlX2RlYWRsaW5lAAAAAAAABg==",
        "AAAAAQAAAAAAAAAAAAAABFZvdGUAAAAEAAAAAAAAAAdjYXN0X2F0AAAAAAYAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAAAAAAKcmVhc29uX3VyaQAAAAAAEAAAAAAAAAAFc3BsaXQAAAAAAAPsAAAAEwAAAAQ=",
        "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAAIAAAAAAAAAAWVGVybXNBbHJlYWR5UmVnaXN0ZXJlZAAAAAAAAQAAAAAAAAANVGVybXNOb3RGb3VuZAAAAAAAAAIAAAAAAAAAD05vdFNvbGVSZXNvbHZlcgAAAAADAAAAOFJldGlyZWQ6IGV2ZXJ5IHBhcnR5IG5vdyBzaWducyB0aGUgdGVybXMsIGZ1bmRlZCBvciBub3QuAAAAE0VzY3Jvd0FscmVhZHlGdW5kZWQAAAAABAAAAAAAAAAMSW52YWxpZFBhbmVsAAAABQAAAAAAAAANSW52YWxpZFF1b3J1bQAAAAAAAAYAAAAAAAAADUludmFsaWRXaW5kb3cAAAAAAAAHAAAAAAAAAAxJbnZhbGlkU3BsaXQAAAAIAAAAAAAAABJQYW5lbE1lbWJlcklzUGFydHkAAAAAAAkAAAAAAAAAEUVzY3Jvd05vdERpc3B1dGVkAAAAAAAACgAAAAAAAAAPQ2FzZUFscmVhZHlPcGVuAAAAAAsAAAAAAAAADENhc2VOb3RGb3VuZAAAAAwAAAAAAAAACE5vdFBhcnR5AAAADQAAAAAAAAAOTm90UGFuZWxNZW1iZXIAAAAAAA4AAAAAAAAAFEV2aWRlbmNlV2luZG93Q2xvc2VkAAAADwAAAAAAAAAPVG9vTXVjaEV2aWRlbmNlAAAAABAAAAAAAAAADVZvdGluZ05vdE9wZW4AAAAAAAARAAAAAAAAAAxWb3RpbmdDbG9zZWQAAAASAAAAAAAAAAxBbHJlYWR5Vm90ZWQAAAATAAAAAAAAABBRdW9ydW1Ob3RSZWFjaGVkAAAAFAAAAAAAAAAPQWxyZWFkeUV4ZWN1dGVkAAAAABUAAAAAAAAAE05vdGhpbmdUb0Rpc3RyaWJ1dGUAAAAAFgAAAAAAAAALVGV4dFRvb0xvbmcAAAAAFwAAAAAAAAAOVG9vTWFueVBhcnRpZXMAAAAAABgAAAAAAAAAE05vdENsaWVudE9yUHJvdmlkZXIAAAAAGQAAAAAAAAAST2ZmZXJBbHJlYWR5U2VhbGVkAAAAAAAaAAAAAAAAAA9PZmZlcnNOb3RTZWFsZWQAAAAAGwAAAAAAAAAVT2ZmZXJEb2VzTm90TWF0Y2hTZWFsAAAAAAAAHAAAAAAAAAAQSW52YWxpZE1pbGVzdG9uZQAAAB0AAAAAAAAAC05vdGhpbmdIZWxkAAAAAB4AAAAAAAAAEENhbm5vdFJlY2VpdmVZZXQAAAAfAAAAAAAAABRPZmZlckFscmVhZHlSZXZlYWxlZAAAACA=",
        "AAAAAQAAAExSdWxlcyBmaXhlZCBiZWZvcmUgYW55IGRpc3B1dGUuIFNwbGl0cyBhcmUgaW4gYmFzaXMgcG9pbnRzIG92ZXIgdGhlIHBhcnRpZXMuAAAAAAAAAAVUZXJtcwAAAAAAAAYAAAAAAAAADWRlZmF1bHRfc3BsaXQAAAAAAAPsAAAAEwAAAAQAAAAAAAAADWV2aWRlbmNlX3NlY3MAAAAAAAAGAAAAAAAAAARraW5kAAAH0AAAAApFc2Nyb3dLaW5kAAAAAAAAAAAABXBhbmVsAAAAAAAD6gAAABMAAAAAAAAABnF1b3J1bQAAAAAABAAAAAAAAAAJdm90ZV9zZWNzAAAAAAAABg==",
        "AAAAAQAAAJtPbmUgcm91bmQgb2Ygc2VhbGVkIG9mZmVycy4gQSBudW1iZXIgaXMgdGhlIHByb3ZpZGVyJ3Mgc2hhcmUgaW4gYmFzaXMgcG9pbnRzOgp0aGUgY2xpZW50J3MgaXMgdGhlIG1vc3QgaXQgd2lsbCBnaXZlLCB0aGUgcHJvdmlkZXIncyB0aGUgbGVhc3QgaXQgd2lsbCB0YWtlLgAAAAAAAAAABk9mZmVycwAAAAAABQAAAAAAAAAKY2xpZW50X2JwcwAAAAAD6AAAAAQAAAAAAAAAC2NsaWVudF9zZWFsAAAAA+gAAAPuAAAAIAAAAAAAAAAMcHJvdmlkZXJfYnBzAAAD6AAAAAQAAAAAAAAADXByb3ZpZGVyX3NlYWwAAAAAAAPoAAAD7gAAACAAAAAAAAAABXJvdW5kAAAAAAAABA==",
        "AAAAAgAAAAAAAAAAAAAAB091dGNvbWUAAAAABAAAAAAAAAAAAAAABE9wZW4AAAAAAAAAL0NsaWVudCBhbmQgcHJvdmlkZXIgc2V0dGxlZCB3aXRoIHNlYWxlZCBvZmZlcnMuAAAAAAdTZXR0bGVkAAAAAAAAAAAAAAAADVBhbmVsRGVjaXNpb24AAAAAAAAAAAAAAAAAAA5EZWZhdWx0QXBwbGllZAAA",
        "AAAABQAAAAAAAAAAAAAAB0NsYWltZWQAAAAAAgAAAAVsYXVkbwAAAAAAAAdjbGFpbWVkAAAAAAQAAAAAAAAABmVzY3JvdwAAAAAAEwAAAAEAAAAAAAAACW1pbGVzdG9uZQAAAAAAAAQAAAAAAAAAAAAAAAJ0bwAAAAAAEwAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC",
        "AAAAAQAAAAAAAAAAAAAACEV2aWRlbmNlAAAABAAAAAAAAAAIZmlsZWRfYXQAAAAGAAAAAAAAAAVwYXJ0eQAAAAAAABMAAAAAAAAABnNoYTI1NgAAAAAD7gAAACAAAAAAAAAAA3VyaQAAAAAQ",
        "AAAABQAAAAAAAAAAAAAACEV4ZWN1dGVkAAAAAgAAAAVsYXVkbwAAAAAAAAhleGVjdXRlZAAAAAUAAAAAAAAABmVzY3JvdwAAAAAAEwAAAAEAAAAAAAAACW1pbGVzdG9uZQAAAAAAAAQAAAAAAAAAAAAAAAdvdXRjb21lAAAAB9AAAAAHT3V0Y29tZQAAAAAAAAAAAAAAAARwYWlkAAAD7AAAABMAAAALAAAAAAAAAAAAAAAEaGVsZAAAA+wAAAATAAAACwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAACFZvdGVDYXN0AAAAAgAAAAVsYXVkbwAAAAAAAAR2b3RlAAAAAwAAAAAAAAAGZXNjcm93AAAAAAATAAAAAQAAAAAAAAAJbWlsZXN0b25lAAAAAAAABAAAAAAAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAAAAAAC",
        "AAAAAgAAAH9XaGljaCBUcnVzdGxlc3MgV29yayBlc2Nyb3cgYnVpbGQgdGhlIGVzY3JvdyBydW5zLiBUaGUgYnVpbGRzIHNoYXJlIHRoZWlyCmRhdGEgdHlwZXM7IHRoZXkgZGlmZmVyIGluIGhvdyBhIGRpc3B1dGUgaXMgcmVzb2x2ZWQuAAAAAAAAAAAKRXNjcm93S2luZAAAAAAABAAAAAAAAABGc2luZ2xlLXJlbGVhc2UtbWFpbi12MiAobWFpbm5ldCk6IGByZXNvbHZlX2Rpc3B1dGUocmVzb2x2ZXIsIHBheW91dHMpYAAAAAAAClNpbmdsZU1haW4AAAAAAAAAAABbc2luZ2xlLXJlbGVhc2UtZGV2ZWxvcC12MiAoVFcgQVBJIG9uIHRlc3RuZXQpOiBgcmVzb2x2ZV9kaXNwdXRlKHJlc29sdmVyLCB0d19mZWUsIHBheW91dHMpYAAAAAANU2luZ2xlRGV2ZWxvcAAAAAAAAAAAAABRbXVsdGktcmVsZWFzZS1tYWluLXYyIChtYWlubmV0KTogYHJlc29sdmVfZGlzcHV0ZShyZXNvbHZlciwgbWlsZXN0b25lcywgcGF5b3V0cylgAAAAAAAACU11bHRpTWFpbgAAAAAAAAAAAABmbXVsdGktcmVsZWFzZS1kZXZlbG9wLXYyIChUVyBBUEkgb24gdGVzdG5ldCk6IGByZXNvbHZlX2Rpc3B1dGUocmVzb2x2ZXIsIHR3X2ZlZSwgbWlsZXN0b25lcywgcGF5b3V0cylgAAAAAAAMTXVsdGlEZXZlbG9w",
        "AAAABQAAAAAAAAAAAAAACkNhc2VPcGVuZWQAAAAAAAIAAAAFbGF1ZG8AAAAAAAAGb3BlbmVkAAAAAAAEAAAAAAAAAAZlc2Nyb3cAAAAAABMAAAABAAAAAAAAAAltaWxlc3RvbmUAAAAAAAAEAAAAAAAAAAAAAAARZXZpZGVuY2VfZGVhZGxpbmUAAAAAAAAGAAAAAAAAAAAAAAANdm90ZV9kZWFkbGluZQAAAAAAAAYAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAClJlZ2lzdGVyZWQAAAAAAAIAAAAFbGF1ZG8AAAAAAAAKcmVnaXN0ZXJlZAAAAAAABAAAAAAAAAAGZXNjcm93AAAAAAATAAAAAQAAAAAAAAAEa2luZAAAB9AAAAAKRXNjcm93S2luZAAAAAAAAAAAAAAAAAAGcXVvcnVtAAAAAAAEAAAAAAAAAAAAAAAKcGFuZWxfc2l6ZQAAAAAABAAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAC09mZmVyU2VhbGVkAAAAAAIAAAAFbGF1ZG8AAAAAAAAGc2VhbGVkAAAAAAAEAAAAAAAAAAZlc2Nyb3cAAAAAABMAAAABAAAAAAAAAAltaWxlc3RvbmUAAAAAAAAEAAAAAAAAAAAAAAAFcm91bmQAAAAAAAAEAAAAAAAAAAAAAAAFcGFydHkAAAAAAAATAAAAAAAAAAI=",
        "AAAAAQAAAAAAAAAAAAAADFJlZ2lzdHJhdGlvbgAAAAUAAABBVGhlIGZpcnN0IGFwcHJvdmVyOiB0aGUgc2lkZSB0aGF0IHBheXMuIFNlYWxzIHRoZSBjbGllbnQncyBvZmZlci4AAAAAAAAGY2xpZW50AAAAAAATAAAAU0V2ZXJ5b25lIHdobyBtYXkgZmlsZSBldmlkZW5jZSBvciBiZSBwYWlkOiBhcHByb3ZlcnMsIHNlcnZpY2UgcHJvdmlkZXJzLCByZWNlaXZlcnMuAAAAAAdwYXJ0aWVzAAAAA+oAAAATAAAAAAAAAA1yZWdpc3RlcmVkX2F0AAAAAAAABgAAAAAAAAAFdGVybXMAAAAAAAfQAAAABVRlcm1zAAAAAAAAAAAAAAV0b2tlbgAAAAAAABM=",
        "AAAABQAAAAAAAAAAAAAADUV2aWRlbmNlRmlsZWQAAAAAAAACAAAABWxhdWRvAAAAAAAACGV2aWRlbmNlAAAABAAAAAAAAAAGZXNjcm93AAAAAAATAAAAAQAAAAAAAAAJbWlsZXN0b25lAAAAAAAABAAAAAAAAAAAAAAABXBhcnR5AAAAAAAAEwAAAAAAAAAAAAAABnNoYTI1NgAAAAAD7gAAACAAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAADU9mZmVyUmV2ZWFsZWQAAAAAAAACAAAABWxhdWRvAAAAAAAACHJldmVhbGVkAAAABQAAAAAAAAAGZXNjcm93AAAAAAATAAAAAQAAAAAAAAAJbWlsZXN0b25lAAAAAAAABAAAAAAAAAAAAAAABXJvdW5kAAAAAAAABAAAAAAAAAAAAAAABXBhcnR5AAAAAAAAEwAAAAAAAAAAAAAAA2JwcwAAAAAEAAAAAAAAAAI=",
        "AAAAAAAAAFZBIHBhbmVsIG1lbWJlciB2b3RlcyBvbmNlIGZvciBhIHNwbGl0LCBhZnRlciBldmlkZW5jZSBjbG9zZXMgYW5kIGJlZm9yZSB2b3RpbmcgY2xvc2VzLgAAAAAABHZvdGUAAAAFAAAAAAAAAAZlc2Nyb3cAAAAAABMAAAAAAAAACW1pbGVzdG9uZQAAAAAAAAQAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAAAAAAFc3BsaXQAAAAAAAPsAAAAEwAAAAQAAAAAAAAACnJlYXNvbl91cmkAAAAAABAAAAABAAAD6QAAAAIAAAAD",
        "AAAAAAAAAIJQYXkgb3V0IGEgc2hhcmUgTGF1ZG8gaGVsZCBiZWNhdXNlIGl0cyByZWNpcGllbnQgY291bGQgbm90IHJlY2VpdmUgYXQKcGF5b3V0IHRpbWUuIEFueW9uZSBtYXkgY2FsbCBvbmNlIHRoZSByZWNpcGllbnQgY2FuIHJlY2VpdmUuAAAAAAAFY2xhaW0AAAAAAAADAAAAAAAAAAZlc2Nyb3cAAAAAABMAAAAAAAAACW1pbGVzdG9uZQAAAAAAAAQAAAAAAAAAAnRvAAAAAAATAAAAAQAAA+kAAAALAAAAAw==",
        "AAAAAAAAAAAAAAAGdHdfZmVlAAAAAAAAAAAAAQAAABM=",
        "AAAAAAAAAIJTZXR0bGUgdGhlIGNhc2UuIEFueW9uZSBtYXkgY2FsbC4gUGF5cyB0aGUgc3BsaXQgYSBxdW9ydW0gdm90ZWQgZm9yLCBvcgp0aGUgZGVmYXVsdCBzcGxpdCBvbmNlIHZvdGluZyBoYXMgY2xvc2VkIHdpdGhvdXQgYSBxdW9ydW0uAAAAAAAHZXhlY3V0ZQAAAAACAAAAAAAAAAZlc2Nyb3cAAAAAABMAAAAAAAAACW1pbGVzdG9uZQAAAAAAAAQAAAABAAAD6QAAA+wAAAATAAAACwAAAAM=",
        "AAAAAAAAAAAAAAAIZ2V0X2Nhc2UAAAACAAAAAAAAAAZlc2Nyb3cAAAAAABMAAAAAAAAACW1pbGVzdG9uZQAAAAAAAAQAAAABAAAD6QAAB9AAAAAEQ2FzZQAAAAM=",
        "AAAAAAAAAMBSZWdpc3RlciBkaXNwdXRlIHRlcm1zIGZvciBhbiBlc2Nyb3cuIExhdWRvIG11c3QgYmUgaXRzIG9uZSBhbmQgb25seQpkaXNwdXRlIHJlc29sdmVyLiBUaGUgZXNjcm93J3MgYWRtaW4gYW5kIGV2ZXJ5IHBhcnR5IG11c3Qgc2lnbiwgc28Kbm9ib2R5IGhhcyBhIHBhbmVsIGltcG9zZWQgb24gdGhlbS4gVGVybXMgYXJlIGltbXV0YWJsZS4AAAAIcmVnaXN0ZXIAAAACAAAAAAAAAAZlc2Nyb3cAAAAAABMAAAAAAAAABXRlcm1zAAAAAAAH0AAAAAVUZXJtcwAAAAAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAAAAAAAAJZ2V0X3ZvdGVzAAAAAAAAAgAAAAAAAAAGZXNjcm93AAAAAAATAAAAAAAAAAltaWxlc3RvbmUAAAAAAAAEAAAAAQAAA+oAAAfQAAAABFZvdGU=",
        "AAAAAAAAAI1PcGVuIGEgY2FzZSBvbmNlIFRydXN0bGVzcyBXb3JrIHNob3dzIHRoZSBlc2Nyb3cgKG9yIHRoZSBtaWxlc3RvbmUpIGluCmRpc3B1dGUuIEFueW9uZSBtYXkgY2FsbC4gYG1pbGVzdG9uZWAgaXMgMCBmb3Igc2luZ2xlLXJlbGVhc2UgZXNjcm93cy4AAAAAAAAJb3Blbl9jYXNlAAAAAAAAAgAAAAAAAAAGZXNjcm93AAAAAAATAAAAAAAAAAltaWxlc3RvbmUAAAAAAAAEAAAAAQAAA+kAAAfQAAAABENhc2UAAAAD",
        "AAAAAAAAAAAAAAAKZ2V0X29mZmVycwAAAAAAAgAAAAAAAAAGZXNjcm93AAAAAAATAAAAAAAAAAltaWxlc3RvbmUAAAAAAAAEAAAAAQAAB9AAAAAGT2ZmZXJzAAA=",
        "AAAAAAAAAEBUaGUgc2VhbCBhIHBhcnR5IHNob3VsZCBzdWJtaXQgZm9yIGBicHNgIGluIGByb3VuZGAgd2l0aCBgc2FsdGAuAAAACm9mZmVyX3NlYWwAAAAAAAMAAAAAAAAABXJvdW5kAAAAAAAABAAAAAAAAAADYnBzAAAAAAQAAAAAAAAABHNhbHQAAAPuAAAAIAAAAAEAAAPuAAAAIA==",
        "AAAAAAAAAIhTZWFsIGFuIG9mZmVyOiBgc2VhbCA9IHNoYTI1Nihyb3VuZCB8fCBicHMgfHwgc2FsdClgLCB3aGVyZSBgYnBzYCBpcyB0aGUKcHJvdmlkZXIncyBzaGFyZS4gT25seSB0aGUgY2FzZSdzIGNsaWVudCBhbmQgcHJvdmlkZXIgbWF5IHNlYWwuAAAACnNlYWxfb2ZmZXIAAAAAAAQAAAAAAAAABmVzY3JvdwAAAAAAEwAAAAAAAAAJbWlsZXN0b25lAAAAAAAABAAAAAAAAAAFcGFydHkAAAAAAAATAAAAAAAAAARzZWFsAAAD7gAAACAAAAABAAAD6QAAAAQAAAAD",
        "AAAAAAAAAC1BbGwgZXZpZGVuY2UgZmlsZWQgaW4gYSBjYXNlLCBwYXJ0eSBieSBwYXJ0eS4AAAAAAAAMZ2V0X2V2aWRlbmNlAAAAAgAAAAAAAAAGZXNjcm93AAAAAAATAAAAAAAAAAltaWxlc3RvbmUAAAAAAAAEAAAAAQAAA+kAAAPqAAAH0AAAAAhFdmlkZW5jZQAAAAM=",
        "AAAAAAAAAMlSZXZlYWwgYSBzZWFsZWQgb2ZmZXIgb25jZSBib3RoIHNpZGVzIGhhdmUgc2VhbGVkLiBXaGVuIGJvdGggYXJlCnJldmVhbGVkIGFuZCB0aGUgY2xpZW50J3MgbnVtYmVyIHJlYWNoZXMgdGhlIHByb3ZpZGVyJ3MsIHRoZSBjYXNlCnNldHRsZXMgYXQgdGhlIG1pZHBvaW50IGFuZCBpcyBwYWlkIG5vdy4gT3RoZXJ3aXNlIGEgbmV3IHJvdW5kIHN0YXJ0cy4AAAAAAAAMcmV2ZWFsX29mZmVyAAAABQAAAAAAAAAGZXNjcm93AAAAAAATAAAAAAAAAAltaWxlc3RvbmUAAAAAAAAEAAAAAAAAAAVwYXJ0eQAAAAAAABMAAAAAAAAAA2JwcwAAAAAEAAAAAAAAAARzYWx0AAAD7gAAACAAAAABAAAD6QAAB9AAAAAHT3V0Y29tZQAAAAAD",
        "AAAAAAAAAMVgdHdfZmVlYCBpcyBUcnVzdGxlc3MgV29yaydzIGZlZSBhY2NvdW50IG9uIHRoaXMgbmV0d29yay4gT25seSBlc2Nyb3dzCmZyb20gVFcncyBgZGV2ZWxvcGAgYnVpbGRzIHRha2UgaXQgYXMgYW4gYXJndW1lbnQ7IGl0IGlzIGZpeGVkIGhlcmUgc28Kbm9ib2R5IGNhbiByZWRpcmVjdCBUcnVzdGxlc3MgV29yaydzIGZlZSB0aHJvdWdoIExhdWRvLgAAAAAAAA1fX2NvbnN0cnVjdG9yAAAAAAAAAQAAAAAAAAAGdHdfZmVlAAAAAAATAAAAAA==",
        "AAAAAAAAAFNBIHBhcnR5IGZpbGVzIGV2aWRlbmNlICh3aGVyZSBpdCBsaXZlcyBhbmQgaXRzIFNIQS0yNTYpIGR1cmluZyB0aGUgZXZpZGVuY2Ugd2luZG93LgAAAAANZmlsZV9ldmlkZW5jZQAAAAAAAAUAAAAAAAAABmVzY3JvdwAAAAAAEwAAAAAAAAAJbWlsZXN0b25lAAAAAAAABAAAAAAAAAAFcGFydHkAAAAAAAATAAAAAAAAAAN1cmkAAAAAEAAAAAAAAAAGc2hhMjU2AAAAAAPuAAAAIAAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAAAAAAAAQZ2V0X3JlZ2lzdHJhdGlvbgAAAAEAAAAAAAAABmVzY3JvdwAAAAAAEwAAAAEAAAPpAAAH0AAAAAxSZWdpc3RyYXRpb24AAAAD" ]),
      options
    )
  }
  public readonly fromJSON = {
    vote: this.txFromJSON<Result<void>>,
        claim: this.txFromJSON<Result<i128>>,
        tw_fee: this.txFromJSON<string>,
        execute: this.txFromJSON<Result<Map<string, i128>>>,
        get_case: this.txFromJSON<Result<Case>>,
        register: this.txFromJSON<Result<void>>,
        get_votes: this.txFromJSON<Array<Vote>>,
        open_case: this.txFromJSON<Result<Case>>,
        get_offers: this.txFromJSON<Offers>,
        offer_seal: this.txFromJSON<Buffer>,
        seal_offer: this.txFromJSON<Result<u32>>,
        get_evidence: this.txFromJSON<Result<Array<Evidence>>>,
        reveal_offer: this.txFromJSON<Result<Outcome>>,
        file_evidence: this.txFromJSON<Result<void>>,
        get_registration: this.txFromJSON<Result<Registration>>
  }
}