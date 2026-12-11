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
  escrow: string;
  evidence: Array<Evidence>;
  evidence_deadline: u64;
  opened_at: u64;
  outcome: Outcome;
  paid: Map<string, i128>;
  reason: string;
  vote_deadline: u64;
  votes: Array<Vote>;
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
   * Kept for ABI stability; late terms now need every party's signature instead.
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
  22: {message:"NothingToDistribute"}
}


/**
 * Rules fixed before funding. Splits are in basis points over the parties.
 */
export interface Terms {
  default_split: Map<string, u32>;
  evidence_secs: u64;
  panel: Array<string>;
  quorum: u32;
  vote_secs: u64;
}

export type Outcome = {tag: "Open", values: void} | {tag: "PanelDecision", values: void} | {tag: "DefaultApplied", values: void};


export interface Evidence {
  filed_at: u64;
  party: string;
  sha256: Buffer;
  uri: string;
}






export interface Registration {
  /**
 * Everyone who may file evidence or be paid: approvers, service providers, receiver.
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
  vote: ({escrow, member, split, reason_uri}: {escrow: string, member: string, split: Map<string, u32>, reason_uri: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a execute transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Settle the dispute. Anyone may call. Pays the quorum split, or the
   * default split once voting has closed without a quorum.
   */
  execute: ({escrow}: {escrow: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Map<string, i128>>>>

  /**
   * Construct and simulate a get_case transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_case: ({escrow}: {escrow: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Case>>>

  /**
   * Construct and simulate a register transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Register dispute terms for an escrow. Laudo must be the escrow's one
   * and only dispute resolver, and the escrow's admin must sign. If the
   * escrow already holds funds, every party must sign too, so terms can
   * never be imposed on money that was deposited without them. Terms are
   * immutable.
   */
  register: ({escrow, terms}: {escrow: string, terms: Terms}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a open_case transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Open a case once the escrow is in dispute on Trustless Work. Anyone may call.
   */
  open_case: ({escrow}: {escrow: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Case>>>

  /**
   * Construct and simulate a file_evidence transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * A party files evidence: where it lives and its SHA-256, during the evidence window.
   */
  file_evidence: ({escrow, party, uri, sha256}: {escrow: string, party: string, uri: string, sha256: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a get_registration transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_registration: ({escrow}: {escrow: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Registration>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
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
    return ContractClient.deploy(null, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAAAQAAAAAAAAAAAAAABENhc2UAAAAJAAAAAAAAAAZlc2Nyb3cAAAAAABMAAAAAAAAACGV2aWRlbmNlAAAD6gAAB9AAAAAIRXZpZGVuY2UAAAAAAAAAEWV2aWRlbmNlX2RlYWRsaW5lAAAAAAAABgAAAAAAAAAJb3BlbmVkX2F0AAAAAAAABgAAAAAAAAAHb3V0Y29tZQAAAAfQAAAAB091dGNvbWUAAAAAAAAAAARwYWlkAAAD7AAAABMAAAALAAAAAAAAAAZyZWFzb24AAAAAABAAAAAAAAAADXZvdGVfZGVhZGxpbmUAAAAAAAAGAAAAAAAAAAV2b3RlcwAAAAAAA+oAAAfQAAAABFZvdGU=",
        "AAAAAQAAAAAAAAAAAAAABFZvdGUAAAAEAAAAAAAAAAdjYXN0X2F0AAAAAAYAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAAAAAAKcmVhc29uX3VyaQAAAAAAEAAAAAAAAAAFc3BsaXQAAAAAAAPsAAAAEwAAAAQ=",
        "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAAFgAAAAAAAAAWVGVybXNBbHJlYWR5UmVnaXN0ZXJlZAAAAAAAAQAAAAAAAAANVGVybXNOb3RGb3VuZAAAAAAAAAIAAAAAAAAAD05vdFNvbGVSZXNvbHZlcgAAAAADAAAATEtlcHQgZm9yIEFCSSBzdGFiaWxpdHk7IGxhdGUgdGVybXMgbm93IG5lZWQgZXZlcnkgcGFydHkncyBzaWduYXR1cmUgaW5zdGVhZC4AAAATRXNjcm93QWxyZWFkeUZ1bmRlZAAAAAAEAAAAAAAAAAxJbnZhbGlkUGFuZWwAAAAFAAAAAAAAAA1JbnZhbGlkUXVvcnVtAAAAAAAABgAAAAAAAAANSW52YWxpZFdpbmRvdwAAAAAAAAcAAAAAAAAADEludmFsaWRTcGxpdAAAAAgAAAAAAAAAElBhbmVsTWVtYmVySXNQYXJ0eQAAAAAACQAAAAAAAAARRXNjcm93Tm90RGlzcHV0ZWQAAAAAAAAKAAAAAAAAAA9DYXNlQWxyZWFkeU9wZW4AAAAACwAAAAAAAAAMQ2FzZU5vdEZvdW5kAAAADAAAAAAAAAAITm90UGFydHkAAAANAAAAAAAAAA5Ob3RQYW5lbE1lbWJlcgAAAAAADgAAAAAAAAAURXZpZGVuY2VXaW5kb3dDbG9zZWQAAAAPAAAAAAAAAA9Ub29NdWNoRXZpZGVuY2UAAAAAEAAAAAAAAAANVm90aW5nTm90T3BlbgAAAAAAABEAAAAAAAAADFZvdGluZ0Nsb3NlZAAAABIAAAAAAAAADEFscmVhZHlWb3RlZAAAABMAAAAAAAAAEFF1b3J1bU5vdFJlYWNoZWQAAAAUAAAAAAAAAA9BbHJlYWR5RXhlY3V0ZWQAAAAAFQAAAAAAAAATTm90aGluZ1RvRGlzdHJpYnV0ZQAAAAAW",
        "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",
        "AAAAAAAAAAAAAAAIZ2V0X2Nhc2UAAAABAAAAAAAAAAZlc2Nyb3cAAAAAABMAAAABAAAD6QAAB9AAAAAEQ2FzZQAAAAM=",
        "AAAAAAAAARxSZWdpc3RlciBkaXNwdXRlIHRlcm1zIGZvciBhbiBlc2Nyb3cuIExhdWRvIG11c3QgYmUgdGhlIGVzY3JvdydzIG9uZQphbmQgb25seSBkaXNwdXRlIHJlc29sdmVyLCBhbmQgdGhlIGVzY3JvdydzIGFkbWluIG11c3Qgc2lnbi4gSWYgdGhlCmVzY3JvdyBhbHJlYWR5IGhvbGRzIGZ1bmRzLCBldmVyeSBwYXJ0eSBtdXN0IHNpZ24gdG9vLCBzbyB0ZXJtcyBjYW4KbmV2ZXIgYmUgaW1wb3NlZCBvbiBtb25leSB0aGF0IHdhcyBkZXBvc2l0ZWQgd2l0aG91dCB0aGVtLiBUZXJtcyBhcmUKaW1tdXRhYmxlLgAAAAhyZWdpc3RlcgAAAAIAAAAAAAAABmVzY3JvdwAAAAAAEwAAAAAAAAAFdGVybXMAAAAAAAfQAAAABVRlcm1zAAAAAAAAAQAAA+kAAAACAAAAAw==",
        "AAAAAAAAAE1PcGVuIGEgY2FzZSBvbmNlIHRoZSBlc2Nyb3cgaXMgaW4gZGlzcHV0ZSBvbiBUcnVzdGxlc3MgV29yay4gQW55b25lIG1heSBjYWxsLgAAAAAAAAlvcGVuX2Nhc2UAAAAAAAABAAAAAAAAAAZlc2Nyb3cAAAAAABMAAAABAAAD6QAAB9AAAAAEQ2FzZQAAAAM=",
        "AAAAAAAAAFNBIHBhcnR5IGZpbGVzIGV2aWRlbmNlOiB3aGVyZSBpdCBsaXZlcyBhbmQgaXRzIFNIQS0yNTYsIGR1cmluZyB0aGUgZXZpZGVuY2Ugd2luZG93LgAAAAANZmlsZV9ldmlkZW5jZQAAAAAAAAQAAAAAAAAABmVzY3JvdwAAAAAAEwAAAAAAAAAFcGFydHkAAAAAAAATAAAAAAAAAAN1cmkAAAAAEAAAAAAAAAAGc2hhMjU2AAAAAAPuAAAAIAAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAAAAAAAAQZ2V0X3JlZ2lzdHJhdGlvbgAAAAEAAAAAAAAABmVzY3JvdwAAAAAAEwAAAAEAAAPpAAAH0AAAAAxSZWdpc3RyYXRpb24AAAAD" ]),
      options
    )
  }
  public readonly fromJSON = {
    vote: this.txFromJSON<Result<void>>,
        execute: this.txFromJSON<Result<Map<string, i128>>>,
        get_case: this.txFromJSON<Result<Case>>,
        register: this.txFromJSON<Result<void>>,
        open_case: this.txFromJSON<Result<Case>>,
        file_evidence: this.txFromJSON<Result<void>>,
        get_registration: this.txFromJSON<Result<Registration>>
  }
}