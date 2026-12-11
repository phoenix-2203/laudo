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




export const EscrowError = {
  1: {message:"EscrowAlreadyInitialized"},
  2: {message:"EscrowNotFound"},
  3: {message:"EscrowAlreadyReleased"},
  4: {message:"EscrowAlreadyResolved"},
  5: {message:"EscrowAlreadyInDispute"},
  6: {message:"EscrowNotInDispute"},
  7: {message:"EscrowOpenedForDisputeResolution"},
  8: {message:"EscrowNotCompleted"},
  9: {message:"EscrowBalanceNotEnoughToSendEarnings"},
  10: {message:"EscrowPropertiesMismatch"},
  11: {message:"FlagsMustBeFalse"},
  12: {message:"AmountCannotBeZero"},
  13: {message:"PlatformFeeTooHigh"},
  14: {message:"InsufficientFundsForEscrowFunding"},
  15: {message:"TooManyEscrowsRequested"},
  16: {message:"InsufficientFundsForResolution"},
  17: {message:"DistributionsMustEqualEscrowBalance"},
  18: {message:"AmountsToBeTransferredShouldBePositive"},
  19: {message:"TotalAmountCannotBeZero"},
  20: {message:"TooManyDistributions"},
  21: {message:"EscrowNotFullyProcessed"},
  22: {message:"Overflow"},
  23: {message:"Underflow"},
  24: {message:"DivisionError"},
  25: {message:"OnlyReleaseSignerCanReleaseEarnings"},
  26: {message:"OnlyDisputeResolverCanExecuteThisFunction"},
  27: {message:"UnauthorizedToChangeDisputeFlag"},
  28: {message:"DisputeResolverCannotDisputeTheEscrow"},
  29: {message:"OnlyAdminAddressExecuteThisFunction"},
  30: {message:"AdminAddressCannotBeChanged"},
  31: {message:"AdminAddressOverlapsWithOtherRole"},
  32: {message:"ApproversListEmpty"},
  33: {message:"ServiceProvidersListEmpty"},
  34: {message:"ReleaseSignersListEmpty"},
  35: {message:"DisputeResolversListEmpty"},
  36: {message:"NoMilestoneDefined"},
  37: {message:"TooManyMilestones"},
  38: {message:"TargetCannotBeZero"},
  39: {message:"PlatformAddressCannotBeChanged"},
  40: {message:"InvalidMilestoneIndex"},
  41: {message:"RoleLimitExceeded"},
  42: {message:"DuplicateAddressInRole"},
  43: {message:"DisputeResolverOverlapsWithOtherRole"},
  44: {message:"MilestoneUpdateNotAllowedWithFunds"},
  45: {message:"TargetExceedsApprovers"},
  46: {message:"StringTooLong"},
  47: {message:"Reentrancy"},
  48: {message:"SignerMustBeApproverAndReleaseSigner"}
}

export const MilestoneError = {
  1: {message:"NoMilestoneDefined"},
  2: {message:"InvalidMilestoneIndex"},
  3: {message:"MilestoneHasAlreadyBeenApproved"},
  4: {message:"ApproverAlreadyApprovedMilestone"},
  5: {message:"EmptyMilestoneStatus"},
  6: {message:"MilestoneToApproveDoesNotExist"},
  7: {message:"MilestoneToUpdateDoesNotExist"},
  8: {message:"BatchMilestoneUpdateEmpty"},
  9: {message:"BatchMilestoneApproveEmpty"},
  10: {message:"OnlyServiceProviderCanChangeMilestoneStatus"},
  11: {message:"UnauthorizedApprover"},
  12: {message:"EscrowNotFound"},
  13: {message:"DuplicateMilestoneIndex"},
  14: {message:"StringTooLong"},
  15: {message:"BatchTooLarge"},
  16: {message:"EscrowAlreadyReleased"},
  17: {message:"EscrowAlreadyResolved"}
}













export interface Roles {
  admin: string;
  approvers: Array<string>;
  dispute_resolvers: Array<string>;
  observers: Array<string>;
  platform: string;
  receiver: string;
  release_signers: Array<string>;
  service_providers: Array<string>;
}


export interface Escrow {
  amount: i128;
  description: string;
  dispute: Dispute;
  engagement_id: string;
  milestones: Array<Milestone>;
  platform_fee: u32;
  receiver_memo: u32;
  released: boolean;
  roles: Roles;
  title: string;
  trustline: Trustline;
}


export interface Dispute {
  is_disputed: boolean;
  reason: string;
  resolved: boolean;
}


export interface Milestone {
  approvals: MilestoneApprovals;
  description: string;
  evidence: string;
  status: string;
}


export interface Trustline {
  address: string;
}


export interface AddressBalance {
  address: string;
  balance: i128;
  trustline_decimals: u32;
}


export interface MilestoneUpdate {
  index: u32;
  new_description: Option<string>;
}


export interface DistributionEntry {
  address: string;
  amount: i128;
}


export interface MilestoneApprovals {
  approval_count: u32;
  approved_by: Array<string>;
  target: u32;
}


/**
 * A milestone appended by `manage_milestones`, at its final index.
 */
export interface MilestoneAddedEntry {
  description_hash: Buffer;
  index: u32;
}


export interface MilestoneStatusEntry {
  /**
 * SHA-256 of the evidence, or `None` if the update left it untouched.
 */
evidence_hash: Option<Buffer>;
  index: u32;
  status: string;
}


/**
 * Which mutable escrow properties an `update_escrow` call changed.
 * `amount` and `platform_fee` also carry before/after values for accounting.
 * `admin`/`platform` are absent: the contract forbids changing them.
 */
export interface EscrowPropertyChanges {
  amount: boolean;
  description: boolean;
  engagement_id: boolean;
  new_amount: i128;
  new_platform_fee: u32;
  old_amount: i128;
  old_platform_fee: u32;
  platform_fee: boolean;
  receiver_memo: boolean;
  roles: boolean;
  title: boolean;
  trustline: boolean;
}


export interface MilestoneStatusUpdate {
  milestone_index: u32;
  new_evidence: Option<string>;
  new_status: string;
}


/**
 * An in-place milestone edit by `manage_milestones`. Each field is `Some`
 * only when that property changed.
 */
export interface MilestoneUpdatedEntry {
  index: u32;
  new_description_hash: Option<Buffer>;
}

export interface Client {
  /**
   * Construct and simulate a get_escrow transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_escrow: (options?: MethodOptions) => Promise<AssembledTransaction<Result<Escrow>>>

  /**
   * Construct and simulate a fund_escrow transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  fund_escrow: ({signer, expected_escrow, amount}: {signer: string, expected_escrow: Escrow, amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a release_funds transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  release_funds: ({release_signer}: {release_signer: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a update_escrow transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  update_escrow: ({admin_address, escrow_properties}: {admin_address: string, escrow_properties: Escrow}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Escrow>>>

  /**
   * Construct and simulate a dispute_escrow transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  dispute_escrow: ({signer, reason}: {signer: string, reason: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a resolve_dispute transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  resolve_dispute: ({dispute_resolver, distributions}: {dispute_resolver: string, distributions: Map<string, i128>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a initialize_escrow transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  initialize_escrow: ({escrow_properties}: {escrow_properties: Escrow}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Escrow>>>

  /**
   * Construct and simulate a manage_milestones transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  manage_milestones: ({admin_address, new_milestones, milestone_updates}: {admin_address: string, new_milestones: Array<Milestone>, milestone_updates: Array<MilestoneUpdate>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Escrow>>>

  /**
   * Construct and simulate a approve_milestones transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  approve_milestones: ({milestone_indices, approver}: {milestone_indices: Array<u32>, approver: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a extend_contract_ttl transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  extend_contract_ttl: ({admin, ledgers_to_extend}: {admin: string, ledgers_to_extend: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a change_milestone_status transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  change_milestone_status: ({updates, service_provider}: {updates: Array<MilestoneStatusUpdate>, service_provider: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a withdraw_remaining_funds transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  withdraw_remaining_funds: ({dispute_resolver, distributions}: {dispute_resolver: string, distributions: Map<string, i128>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a get_escrow_by_contract_id transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_escrow_by_contract_id: ({contract_id}: {contract_id: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Escrow>>>

  /**
   * Construct and simulate a get_multiple_escrow_balances transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_multiple_escrow_balances: ({addresses}: {addresses: Array<string>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Array<AddressBalance>>>>

  /**
   * Construct and simulate a tw_new_single_release_escrow transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  tw_new_single_release_escrow: ({signer, wasm_hash, salt, init_fn, init_args, constructor_args}: {signer: string, wasm_hash: Buffer, salt: Buffer, init_fn: string, init_args: Array<any>, constructor_args: Array<any>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<readonly [string, any]>>>

  /**
   * Construct and simulate a approve_and_release_milestones transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  approve_and_release_milestones: ({signer, milestone_indices}: {signer: string, milestone_indices: Array<u32>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
        /** Constructor/Initialization Args for the contract's `__constructor` method */
        {admin, approved_wasm_hash}: {admin: string, approved_wasm_hash: Buffer},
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
    return ContractClient.deploy({admin, approved_wasm_hash}, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAABAAAAAAAAAAAAAAAC0VzY3Jvd0Vycm9yAAAAADAAAAAAAAAAGEVzY3Jvd0FscmVhZHlJbml0aWFsaXplZAAAAAEAAAAAAAAADkVzY3Jvd05vdEZvdW5kAAAAAAACAAAAAAAAABVFc2Nyb3dBbHJlYWR5UmVsZWFzZWQAAAAAAAADAAAAAAAAABVFc2Nyb3dBbHJlYWR5UmVzb2x2ZWQAAAAAAAAEAAAAAAAAABZFc2Nyb3dBbHJlYWR5SW5EaXNwdXRlAAAAAAAFAAAAAAAAABJFc2Nyb3dOb3RJbkRpc3B1dGUAAAAAAAYAAAAAAAAAIEVzY3Jvd09wZW5lZEZvckRpc3B1dGVSZXNvbHV0aW9uAAAABwAAAAAAAAASRXNjcm93Tm90Q29tcGxldGVkAAAAAAAIAAAAAAAAACRFc2Nyb3dCYWxhbmNlTm90RW5vdWdoVG9TZW5kRWFybmluZ3MAAAAJAAAAAAAAABhFc2Nyb3dQcm9wZXJ0aWVzTWlzbWF0Y2gAAAAKAAAAAAAAABBGbGFnc011c3RCZUZhbHNlAAAACwAAAAAAAAASQW1vdW50Q2Fubm90QmVaZXJvAAAAAAAMAAAAAAAAABJQbGF0Zm9ybUZlZVRvb0hpZ2gAAAAAAA0AAAAAAAAAIUluc3VmZmljaWVudEZ1bmRzRm9yRXNjcm93RnVuZGluZwAAAAAAAA4AAAAAAAAAF1Rvb01hbnlFc2Nyb3dzUmVxdWVzdGVkAAAAAA8AAAAAAAAAHkluc3VmZmljaWVudEZ1bmRzRm9yUmVzb2x1dGlvbgAAAAAAEAAAAAAAAAAjRGlzdHJpYnV0aW9uc011c3RFcXVhbEVzY3Jvd0JhbGFuY2UAAAAAEQAAAAAAAAAmQW1vdW50c1RvQmVUcmFuc2ZlcnJlZFNob3VsZEJlUG9zaXRpdmUAAAAAABIAAAAAAAAAF1RvdGFsQW1vdW50Q2Fubm90QmVaZXJvAAAAABMAAAAAAAAAFFRvb01hbnlEaXN0cmlidXRpb25zAAAAFAAAAAAAAAAXRXNjcm93Tm90RnVsbHlQcm9jZXNzZWQAAAAAFQAAAAAAAAAIT3ZlcmZsb3cAAAAWAAAAAAAAAAlVbmRlcmZsb3cAAAAAAAAXAAAAAAAAAA1EaXZpc2lvbkVycm9yAAAAAAAAGAAAAAAAAAAjT25seVJlbGVhc2VTaWduZXJDYW5SZWxlYXNlRWFybmluZ3MAAAAAGQAAAAAAAAApT25seURpc3B1dGVSZXNvbHZlckNhbkV4ZWN1dGVUaGlzRnVuY3Rpb24AAAAAAAAaAAAAAAAAAB9VbmF1dGhvcml6ZWRUb0NoYW5nZURpc3B1dGVGbGFnAAAAABsAAAAAAAAAJURpc3B1dGVSZXNvbHZlckNhbm5vdERpc3B1dGVUaGVFc2Nyb3cAAAAAAAAcAAAAAAAAACNPbmx5QWRtaW5BZGRyZXNzRXhlY3V0ZVRoaXNGdW5jdGlvbgAAAAAdAAAAAAAAABtBZG1pbkFkZHJlc3NDYW5ub3RCZUNoYW5nZWQAAAAAHgAAAAAAAAAhQWRtaW5BZGRyZXNzT3ZlcmxhcHNXaXRoT3RoZXJSb2xlAAAAAAAAHwAAAAAAAAASQXBwcm92ZXJzTGlzdEVtcHR5AAAAAAAgAAAAAAAAABlTZXJ2aWNlUHJvdmlkZXJzTGlzdEVtcHR5AAAAAAAAIQAAAAAAAAAXUmVsZWFzZVNpZ25lcnNMaXN0RW1wdHkAAAAAIgAAAAAAAAAZRGlzcHV0ZVJlc29sdmVyc0xpc3RFbXB0eQAAAAAAACMAAAAAAAAAEk5vTWlsZXN0b25lRGVmaW5lZAAAAAAAJAAAAAAAAAARVG9vTWFueU1pbGVzdG9uZXMAAAAAAAAlAAAAAAAAABJUYXJnZXRDYW5ub3RCZVplcm8AAAAAACYAAAAAAAAAHlBsYXRmb3JtQWRkcmVzc0Nhbm5vdEJlQ2hhbmdlZAAAAAAAJwAAAAAAAAAVSW52YWxpZE1pbGVzdG9uZUluZGV4AAAAAAAAKAAAAAAAAAARUm9sZUxpbWl0RXhjZWVkZWQAAAAAAAApAAAAAAAAABZEdXBsaWNhdGVBZGRyZXNzSW5Sb2xlAAAAAAAqAAAAAAAAACREaXNwdXRlUmVzb2x2ZXJPdmVybGFwc1dpdGhPdGhlclJvbGUAAAArAAAAAAAAACJNaWxlc3RvbmVVcGRhdGVOb3RBbGxvd2VkV2l0aEZ1bmRzAAAAAAAsAAAAAAAAABZUYXJnZXRFeGNlZWRzQXBwcm92ZXJzAAAAAAAtAAAAAAAAAA1TdHJpbmdUb29Mb25nAAAAAAAALgAAAAAAAAAKUmVlbnRyYW5jeQAAAAAALwAAAAAAAAAkU2lnbmVyTXVzdEJlQXBwcm92ZXJBbmRSZWxlYXNlU2lnbmVyAAAAMA==",
        "AAAABAAAAAAAAAAAAAAADk1pbGVzdG9uZUVycm9yAAAAAAARAAAAAAAAABJOb01pbGVzdG9uZURlZmluZWQAAAAAAAEAAAAAAAAAFUludmFsaWRNaWxlc3RvbmVJbmRleAAAAAAAAAIAAAAAAAAAH01pbGVzdG9uZUhhc0FscmVhZHlCZWVuQXBwcm92ZWQAAAAAAwAAAAAAAAAgQXBwcm92ZXJBbHJlYWR5QXBwcm92ZWRNaWxlc3RvbmUAAAAEAAAAAAAAABRFbXB0eU1pbGVzdG9uZVN0YXR1cwAAAAUAAAAAAAAAHk1pbGVzdG9uZVRvQXBwcm92ZURvZXNOb3RFeGlzdAAAAAAABgAAAAAAAAAdTWlsZXN0b25lVG9VcGRhdGVEb2VzTm90RXhpc3QAAAAAAAAHAAAAAAAAABlCYXRjaE1pbGVzdG9uZVVwZGF0ZUVtcHR5AAAAAAAACAAAAAAAAAAaQmF0Y2hNaWxlc3RvbmVBcHByb3ZlRW1wdHkAAAAAAAkAAAAAAAAAK09ubHlTZXJ2aWNlUHJvdmlkZXJDYW5DaGFuZ2VNaWxlc3RvbmVTdGF0dXMAAAAACgAAAAAAAAAUVW5hdXRob3JpemVkQXBwcm92ZXIAAAALAAAAAAAAAA5Fc2Nyb3dOb3RGb3VuZAAAAAAADAAAAAAAAAAXRHVwbGljYXRlTWlsZXN0b25lSW5kZXgAAAAADQAAAAAAAAANU3RyaW5nVG9vTG9uZwAAAAAAAA4AAAAAAAAADUJhdGNoVG9vTGFyZ2UAAAAAAAAPAAAAAAAAABVFc2Nyb3dBbHJlYWR5UmVsZWFzZWQAAAAAAAAQAAAAAAAAABVFc2Nyb3dBbHJlYWR5UmVzb2x2ZWQAAAAAAAAR",
        "AAAABQAAAAAAAAAAAAAAB0Z1bmRFc2MAAAAAAQAAAAd0d19mdW5kAAAAAAQAAAAAAAAADWVuZ2FnZW1lbnRfaWQAAAAAAAAQAAAAAQAAAAAAAAAGZnVuZGVyAAAAAAATAAAAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAAAAAAMZnVuZGVkX3RvdGFsAAAACwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAB0luaXRFc2MAAAAAAQAAAAd0d19pbml0AAAAAAUAAAAAAAAADWVuZ2FnZW1lbnRfaWQAAAAAAAAQAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAAAAAAMcGxhdGZvcm1fZmVlAAAABAAAAAAAAAAAAAAACXRydXN0bGluZQAAAAAAABMAAAAAAAAAAAAAAAhyZWNlaXZlcgAAABMAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAClJlbGVhc2VFc2MAAAAAAAEAAAAKdHdfcmVsZWFzZQAAAAAABwAAAAAAAAANZW5nYWdlbWVudF9pZAAAAAAAABAAAAABAAAAAAAAAA5yZWxlYXNlX3NpZ25lcgAAAAAAEwAAAAAAAAAAAAAACHJlY2VpdmVyAAAAEwAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAAAAAADHBsYXRmb3JtX2ZlZQAAAAsAAAAAAAAAAAAAABJ0cnVzdGxlc3Nfd29ya19mZWUAAAAAAAsAAAAAAAAAAAAAAApuZXRfYW1vdW50AAAAAAALAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAC1R0bEV4dGVuZGVkAAAAAAEAAAANdHdfdHRsX2V4dGVuZAAAAAAAAAMAAAAAAAAADWVuZ2FnZW1lbnRfaWQAAAAAAAAQAAAAAQAAAAAAAAAFYWRtaW4AAAAAAAATAAAAAAAAAAAAAAARbGVkZ2Vyc190b19leHRlbmQAAAAAAAAEAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAADUVzY3Jvd1VwZGF0ZWQAAAAAAAABAAAACXR3X3VwZGF0ZQAAAAAAAAMAAAAAAAAADWVuZ2FnZW1lbnRfaWQAAAAAAAAQAAAAAQAAAAAAAAAFYWRtaW4AAAAAAAATAAAAAAAAAAAAAAAHY2hhbmdlcwAAAAfQAAAAFUVzY3Jvd1Byb3BlcnR5Q2hhbmdlcwAAAAAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAADkVzY3Jvd0Rpc3B1dGVkAAAAAAABAAAACnR3X2Rpc3B1dGUAAAAAAAMAAAAAAAAADWVuZ2FnZW1lbnRfaWQAAAAAAAAQAAAAAQAAAAAAAAAGc2lnbmVyAAAAAAATAAAAAAAAAAAAAAAGcmVhc29uAAAAAAAQAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAADkZ1bmRzV2l0aGRyYXduAAAAAAABAAAAC3R3X3dpdGhkcmF3AAAAAAUAAAAAAAAADWVuZ2FnZW1lbnRfaWQAAAAAAAAQAAAAAQAAAAAAAAAQZGlzcHV0ZV9yZXNvbHZlcgAAABMAAAAAAAAAAAAAAAxwbGF0Zm9ybV9mZWUAAAALAAAAAAAAAAAAAAASdHJ1c3RsZXNzX3dvcmtfZmVlAAAAAAALAAAAAAAAAAAAAAANZGlzdHJpYnV0aW9ucwAAAAAAA+oAAAfQAAAAEURpc3RyaWJ1dGlvbkVudHJ5AAAAAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAD0Rpc3B1dGVSZXNvbHZlZAAAAAABAAAAD3R3X2Rpc3BfcmVzb2x2ZQAAAAAFAAAAAAAAAA1lbmdhZ2VtZW50X2lkAAAAAAAAEAAAAAEAAAAAAAAAEGRpc3B1dGVfcmVzb2x2ZXIAAAATAAAAAAAAAAAAAAAMcGxhdGZvcm1fZmVlAAAACwAAAAAAAAAAAAAAEnRydXN0bGVzc193b3JrX2ZlZQAAAAAACwAAAAAAAAAAAAAADWRpc3RyaWJ1dGlvbnMAAAAAAAPqAAAH0AAAABFEaXN0cmlidXRpb25FbnRyeQAAAAAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAEU1pbGVzdG9uZXNNYW5hZ2VkAAAAAAAAAQAAAAx0d19tc19tYW5hZ2UAAAAGAAAAAAAAAA1lbmdhZ2VtZW50X2lkAAAAAAAAEAAAAAEAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAAAAAAC2FkZGVkX2NvdW50AAAAAAQAAAAAAAAAAAAAAA11cGRhdGVkX2NvdW50AAAAAAAABAAAAAAAAABCTWlsZXN0b25lcyBhcHBlbmRlZCBieSB0aGlzIGNhbGwgKGZpbmFsIGluZGV4ICsgZGVzY3JpcHRpb24gaGFzaCkuAAAAAAAFYWRkZWQAAAAAAAPqAAAH0AAAABNNaWxlc3RvbmVBZGRlZEVudHJ5AAAAAAAAAABCSW4tcGxhY2UgZWRpdHMgYXBwbGllZCBieSB0aGlzIGNhbGwgKGluZGV4ICsgY2hhbmdlZCBmaWVsZHMgb25seSkuAAAAAAAHdXBkYXRlZAAAAAPqAAAH0AAAABVNaWxlc3RvbmVVcGRhdGVkRW50cnkAAAAAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAEk1pbGVzdG9uZXNBcHByb3ZlZAAAAAAAAQAAAA10d19tc19hcHByb3ZlAAAAAAAAAwAAAAAAAAANZW5nYWdlbWVudF9pZAAAAAAAABAAAAABAAAAAAAAAAhhcHByb3ZlcgAAABMAAAAAAAAAAAAAABFtaWxlc3RvbmVfaW5kaWNlcwAAAAAAA+oAAAAEAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAFk1pbGVzdG9uZVN0YXR1c0NoYW5nZWQAAAAAAAEAAAAMdHdfbXNfY2hhbmdlAAAAAwAAAAAAAAANZW5nYWdlbWVudF9pZAAAAAAAABAAAAABAAAAAAAAABBzZXJ2aWNlX3Byb3ZpZGVyAAAAEwAAAAAAAAAAAAAAB3VwZGF0ZXMAAAAD6gAAB9AAAAAUTWlsZXN0b25lU3RhdHVzRW50cnkAAAAAAAAAAg==",
        "AAAAAQAAAAAAAAAAAAAABVJvbGVzAAAAAAAACAAAAAAAAAAFYWRtaW4AAAAAAAATAAAAAAAAAAlhcHByb3ZlcnMAAAAAAAPqAAAAEwAAAAAAAAARZGlzcHV0ZV9yZXNvbHZlcnMAAAAAAAPqAAAAEwAAAAAAAAAJb2JzZXJ2ZXJzAAAAAAAD6gAAABMAAAAAAAAACHBsYXRmb3JtAAAAEwAAAAAAAAAIcmVjZWl2ZXIAAAATAAAAAAAAAA9yZWxlYXNlX3NpZ25lcnMAAAAD6gAAABMAAAAAAAAAEXNlcnZpY2VfcHJvdmlkZXJzAAAAAAAD6gAAABM=",
        "AAAAAQAAAAAAAAAAAAAABkVzY3JvdwAAAAAACwAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAtkZXNjcmlwdGlvbgAAAAAQAAAAAAAAAAdkaXNwdXRlAAAAB9AAAAAHRGlzcHV0ZQAAAAAAAAAADWVuZ2FnZW1lbnRfaWQAAAAAAAAQAAAAAAAAAAptaWxlc3RvbmVzAAAAAAPqAAAH0AAAAAlNaWxlc3RvbmUAAAAAAAAAAAAADHBsYXRmb3JtX2ZlZQAAAAQAAAAAAAAADXJlY2VpdmVyX21lbW8AAAAAAAAEAAAAAAAAAAhyZWxlYXNlZAAAAAEAAAAAAAAABXJvbGVzAAAAAAAH0AAAAAVSb2xlcwAAAAAAAAAAAAAFdGl0bGUAAAAAAAAQAAAAAAAAAAl0cnVzdGxpbmUAAAAAAAfQAAAACVRydXN0bGluZQAAAA==",
        "AAAAAQAAAAAAAAAAAAAAB0Rpc3B1dGUAAAAAAwAAAAAAAAALaXNfZGlzcHV0ZWQAAAAAAQAAAAAAAAAGcmVhc29uAAAAAAAQAAAAAAAAAAhyZXNvbHZlZAAAAAE=",
        "AAAAAQAAAAAAAAAAAAAACU1pbGVzdG9uZQAAAAAAAAQAAAAAAAAACWFwcHJvdmFscwAAAAAAB9AAAAASTWlsZXN0b25lQXBwcm92YWxzAAAAAAAAAAAAC2Rlc2NyaXB0aW9uAAAAABAAAAAAAAAACGV2aWRlbmNlAAAAEAAAAAAAAAAGc3RhdHVzAAAAAAAQ",
        "AAAAAQAAAAAAAAAAAAAACVRydXN0bGluZQAAAAAAAAEAAAAAAAAAB2FkZHJlc3MAAAAAEw==",
        "AAAAAQAAAAAAAAAAAAAADkFkZHJlc3NCYWxhbmNlAAAAAAADAAAAAAAAAAdhZGRyZXNzAAAAABMAAAAAAAAAB2JhbGFuY2UAAAAACwAAAAAAAAASdHJ1c3RsaW5lX2RlY2ltYWxzAAAAAAAE",
        "AAAAAQAAAAAAAAAAAAAAD01pbGVzdG9uZVVwZGF0ZQAAAAACAAAAAAAAAAVpbmRleAAAAAAAAAQAAAAAAAAAD25ld19kZXNjcmlwdGlvbgAAAAPoAAAAEA==",
        "AAAAAQAAAAAAAAAAAAAAEURpc3RyaWJ1dGlvbkVudHJ5AAAAAAAAAgAAAAAAAAAHYWRkcmVzcwAAAAATAAAAAAAAAAZhbW91bnQAAAAAAAs=",
        "AAAAAQAAAAAAAAAAAAAAEk1pbGVzdG9uZUFwcHJvdmFscwAAAAAAAwAAAAAAAAAOYXBwcm92YWxfY291bnQAAAAAAAQAAAAAAAAAC2FwcHJvdmVkX2J5AAAAA+oAAAATAAAAAAAAAAZ0YXJnZXQAAAAAAAQ=",
        "AAAAAQAAAEBBIG1pbGVzdG9uZSBhcHBlbmRlZCBieSBgbWFuYWdlX21pbGVzdG9uZXNgLCBhdCBpdHMgZmluYWwgaW5kZXguAAAAAAAAABNNaWxlc3RvbmVBZGRlZEVudHJ5AAAAAAIAAAAAAAAAEGRlc2NyaXB0aW9uX2hhc2gAAAPuAAAAIAAAAAAAAAAFaW5kZXgAAAAAAAAE",
        "AAAAAQAAAAAAAAAAAAAAFE1pbGVzdG9uZVN0YXR1c0VudHJ5AAAAAwAAAENTSEEtMjU2IG9mIHRoZSBldmlkZW5jZSwgb3IgYE5vbmVgIGlmIHRoZSB1cGRhdGUgbGVmdCBpdCB1bnRvdWNoZWQuAAAAAA1ldmlkZW5jZV9oYXNoAAAAAAAD6AAAA+4AAAAgAAAAAAAAAAVpbmRleAAAAAAAAAQAAAAAAAAABnN0YXR1cwAAAAAAEA==",
        "AAAAAQAAAM5XaGljaCBtdXRhYmxlIGVzY3JvdyBwcm9wZXJ0aWVzIGFuIGB1cGRhdGVfZXNjcm93YCBjYWxsIGNoYW5nZWQuCmBhbW91bnRgIGFuZCBgcGxhdGZvcm1fZmVlYCBhbHNvIGNhcnJ5IGJlZm9yZS9hZnRlciB2YWx1ZXMgZm9yIGFjY291bnRpbmcuCmBhZG1pbmAvYHBsYXRmb3JtYCBhcmUgYWJzZW50OiB0aGUgY29udHJhY3QgZm9yYmlkcyBjaGFuZ2luZyB0aGVtLgAAAAAAAAAAABVFc2Nyb3dQcm9wZXJ0eUNoYW5nZXMAAAAAAAAMAAAAAAAAAAZhbW91bnQAAAAAAAEAAAAAAAAAC2Rlc2NyaXB0aW9uAAAAAAEAAAAAAAAADWVuZ2FnZW1lbnRfaWQAAAAAAAABAAAAAAAAAApuZXdfYW1vdW50AAAAAAALAAAAAAAAABBuZXdfcGxhdGZvcm1fZmVlAAAABAAAAAAAAAAKb2xkX2Ftb3VudAAAAAAACwAAAAAAAAAQb2xkX3BsYXRmb3JtX2ZlZQAAAAQAAAAAAAAADHBsYXRmb3JtX2ZlZQAAAAEAAAAAAAAADXJlY2VpdmVyX21lbW8AAAAAAAABAAAAAAAAAAVyb2xlcwAAAAAAAAEAAAAAAAAABXRpdGxlAAAAAAAAAQAAAAAAAAAJdHJ1c3RsaW5lAAAAAAAAAQ==",
        "AAAAAQAAAAAAAAAAAAAAFU1pbGVzdG9uZVN0YXR1c1VwZGF0ZQAAAAAAAAMAAAAAAAAAD21pbGVzdG9uZV9pbmRleAAAAAAEAAAAAAAAAAxuZXdfZXZpZGVuY2UAAAPoAAAAEAAAAAAAAAAKbmV3X3N0YXR1cwAAAAAAEA==",
        "AAAAAQAAAGhBbiBpbi1wbGFjZSBtaWxlc3RvbmUgZWRpdCBieSBgbWFuYWdlX21pbGVzdG9uZXNgLiBFYWNoIGZpZWxkIGlzIGBTb21lYApvbmx5IHdoZW4gdGhhdCBwcm9wZXJ0eSBjaGFuZ2VkLgAAAAAAAAAVTWlsZXN0b25lVXBkYXRlZEVudHJ5AAAAAAAAAgAAAAAAAAAFaW5kZXgAAAAAAAAEAAAAAAAAABRuZXdfZGVzY3JpcHRpb25faGFzaAAAA+gAAAPuAAAAIA==",
        "AAAAAAAAAAAAAAAKZ2V0X2VzY3JvdwAAAAAAAAAAAAEAAAPpAAAH0AAAAAZFc2Nyb3cAAAAAB9AAAAALRXNjcm93RXJyb3IA",
        "AAAAAAAAAAAAAAALZnVuZF9lc2Nyb3cAAAAAAwAAAAAAAAAGc2lnbmVyAAAAAAATAAAAAAAAAA9leHBlY3RlZF9lc2Nyb3cAAAAH0AAAAAZFc2Nyb3cAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAQAAA+kAAAACAAAH0AAAAAtFc2Nyb3dFcnJvcgA=",
        "AAAAAAAAAAAAAAANX19jb25zdHJ1Y3RvcgAAAAAAAAIAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAASYXBwcm92ZWRfd2FzbV9oYXNoAAAAAAPuAAAAIAAAAAA=",
        "AAAAAAAAAAAAAAANcmVsZWFzZV9mdW5kcwAAAAAAAAEAAAAAAAAADnJlbGVhc2Vfc2lnbmVyAAAAAAATAAAAAQAAA+kAAAACAAAH0AAAAAtFc2Nyb3dFcnJvcgA=",
        "AAAAAAAAAAAAAAANdXBkYXRlX2VzY3JvdwAAAAAAAAIAAAAAAAAADWFkbWluX2FkZHJlc3MAAAAAAAATAAAAAAAAABFlc2Nyb3dfcHJvcGVydGllcwAAAAAAB9AAAAAGRXNjcm93AAAAAAABAAAD6QAAB9AAAAAGRXNjcm93AAAAAAfQAAAAC0VzY3Jvd0Vycm9yAA==",
        "AAAAAAAAAAAAAAAOZGlzcHV0ZV9lc2Nyb3cAAAAAAAIAAAAAAAAABnNpZ25lcgAAAAAAEwAAAAAAAAAGcmVhc29uAAAAAAAQAAAAAQAAA+kAAAACAAAH0AAAAAtFc2Nyb3dFcnJvcgA=",
        "AAAAAAAAAAAAAAAPcmVzb2x2ZV9kaXNwdXRlAAAAAAIAAAAAAAAAEGRpc3B1dGVfcmVzb2x2ZXIAAAATAAAAAAAAAA1kaXN0cmlidXRpb25zAAAAAAAD7AAAABMAAAALAAAAAQAAA+kAAAACAAAH0AAAAAtFc2Nyb3dFcnJvcgA=",
        "AAAAAAAAAAAAAAARaW5pdGlhbGl6ZV9lc2Nyb3cAAAAAAAABAAAAAAAAABFlc2Nyb3dfcHJvcGVydGllcwAAAAAAB9AAAAAGRXNjcm93AAAAAAABAAAD6QAAB9AAAAAGRXNjcm93AAAAAAfQAAAAC0VzY3Jvd0Vycm9yAA==",
        "AAAAAAAAAAAAAAARbWFuYWdlX21pbGVzdG9uZXMAAAAAAAADAAAAAAAAAA1hZG1pbl9hZGRyZXNzAAAAAAAAEwAAAAAAAAAObmV3X21pbGVzdG9uZXMAAAAAA+oAAAfQAAAACU1pbGVzdG9uZQAAAAAAAAAAAAARbWlsZXN0b25lX3VwZGF0ZXMAAAAAAAPqAAAH0AAAAA9NaWxlc3RvbmVVcGRhdGUAAAAAAQAAA+kAAAfQAAAABkVzY3JvdwAAAAAH0AAAAAtFc2Nyb3dFcnJvcgA=",
        "AAAAAAAAAAAAAAASYXBwcm92ZV9taWxlc3RvbmVzAAAAAAACAAAAAAAAABFtaWxlc3RvbmVfaW5kaWNlcwAAAAAAA+oAAAAEAAAAAAAAAAhhcHByb3ZlcgAAABMAAAABAAAD6QAAAAIAAAfQAAAADk1pbGVzdG9uZUVycm9yAAA=",
        "AAAAAAAAAAAAAAATZXh0ZW5kX2NvbnRyYWN0X3R0bAAAAAACAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAAAAAAEWxlZGdlcnNfdG9fZXh0ZW5kAAAAAAAABAAAAAEAAAPpAAAAAgAAB9AAAAALRXNjcm93RXJyb3IA",
        "AAAAAAAAAAAAAAAXY2hhbmdlX21pbGVzdG9uZV9zdGF0dXMAAAAAAgAAAAAAAAAHdXBkYXRlcwAAAAPqAAAH0AAAABVNaWxlc3RvbmVTdGF0dXNVcGRhdGUAAAAAAAAAAAAAEHNlcnZpY2VfcHJvdmlkZXIAAAATAAAAAQAAA+kAAAACAAAH0AAAAA5NaWxlc3RvbmVFcnJvcgAA",
        "AAAAAAAAAAAAAAAYd2l0aGRyYXdfcmVtYWluaW5nX2Z1bmRzAAAAAgAAAAAAAAAQZGlzcHV0ZV9yZXNvbHZlcgAAABMAAAAAAAAADWRpc3RyaWJ1dGlvbnMAAAAAAAPsAAAAEwAAAAsAAAABAAAD6QAAAAIAAAfQAAAAC0VzY3Jvd0Vycm9yAA==",
        "AAAAAAAAAAAAAAAZZ2V0X2VzY3Jvd19ieV9jb250cmFjdF9pZAAAAAAAAAEAAAAAAAAAC2NvbnRyYWN0X2lkAAAAABMAAAABAAAD6QAAB9AAAAAGRXNjcm93AAAAAAfQAAAAC0VzY3Jvd0Vycm9yAA==",
        "AAAAAAAAAAAAAAAcZ2V0X211bHRpcGxlX2VzY3Jvd19iYWxhbmNlcwAAAAEAAAAAAAAACWFkZHJlc3NlcwAAAAAAA+oAAAATAAAAAQAAA+kAAAPqAAAH0AAAAA5BZGRyZXNzQmFsYW5jZQAAAAAH0AAAAAtFc2Nyb3dFcnJvcgA=",
        "AAAAAAAAAAAAAAAcdHdfbmV3X3NpbmdsZV9yZWxlYXNlX2VzY3JvdwAAAAYAAAAAAAAABnNpZ25lcgAAAAAAEwAAAAAAAAAJd2FzbV9oYXNoAAAAAAAD7gAAACAAAAAAAAAABHNhbHQAAAPuAAAAIAAAAAAAAAAHaW5pdF9mbgAAAAARAAAAAAAAAAlpbml0X2FyZ3MAAAAAAAPqAAAAAAAAAAAAAAAQY29uc3RydWN0b3JfYXJncwAAA+oAAAAAAAAAAQAAA+kAAAPtAAAAAgAAABMAAAAAAAAH0AAAAAtFc2Nyb3dFcnJvcgA=",
        "AAAAAAAAAAAAAAAeYXBwcm92ZV9hbmRfcmVsZWFzZV9taWxlc3RvbmVzAAAAAAACAAAAAAAAAAZzaWduZXIAAAAAABMAAAAAAAAAEW1pbGVzdG9uZV9pbmRpY2VzAAAAAAAD6gAAAAQAAAABAAAD6QAAAAIAAAfQAAAAC0VzY3Jvd0Vycm9yAA==" ]),
      options
    )
  }
  public readonly fromJSON = {
    get_escrow: this.txFromJSON<Result<Escrow>>,
        fund_escrow: this.txFromJSON<Result<void>>,
        release_funds: this.txFromJSON<Result<void>>,
        update_escrow: this.txFromJSON<Result<Escrow>>,
        dispute_escrow: this.txFromJSON<Result<void>>,
        resolve_dispute: this.txFromJSON<Result<void>>,
        initialize_escrow: this.txFromJSON<Result<Escrow>>,
        manage_milestones: this.txFromJSON<Result<Escrow>>,
        approve_milestones: this.txFromJSON<Result<void>>,
        extend_contract_ttl: this.txFromJSON<Result<void>>,
        change_milestone_status: this.txFromJSON<Result<void>>,
        withdraw_remaining_funds: this.txFromJSON<Result<void>>,
        get_escrow_by_contract_id: this.txFromJSON<Result<Escrow>>,
        get_multiple_escrow_balances: this.txFromJSON<Result<Array<AddressBalance>>>,
        tw_new_single_release_escrow: this.txFromJSON<Result<readonly [string, any]>>,
        approve_and_release_milestones: this.txFromJSON<Result<void>>
  }
}