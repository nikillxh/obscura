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


export const networks = {
  testnet: {
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: "CCKPXUVDZYB4W5ECJUSOYTEV7DAKFOZNFHTZ6FY36HVNJAIAZZEGR3RH",
  }
} as const

export const Errors = {
  1: {message:"NotInitialized"},
  2: {message:"MalformedVerifyingKey"},
  3: {message:"InvalidProof"},
  4: {message:"CommitmentMismatch"},
  5: {message:"StalePrice"},
  6: {message:"NotSolvent"},
  7: {message:"StillSolvent"},
  8: {message:"NoPosition"}
}


export interface Proof {
  a: Buffer;
  b: Buffer;
  c: Buffer;
}

export type DataKey = {tag: "Vk", values: void} | {tag: "Price", values: void} | {tag: "Pos", values: readonly [string]};


export interface Position {
  collateral: i128;
  commitment: u256;
  open: boolean;
}


export interface VerificationKey {
  alpha: Buffer;
  beta: Buffer;
  delta: Buffer;
  gamma: Buffer;
  ic: Array<Buffer>;
}

export interface Client {
  /**
   * Construct and simulate a init transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Store the circuit's verification key. Called once at deploy time.
   */
  init: ({vk}: {vk: VerificationKey}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a open transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Open a position. Only the Poseidon commitment and collateral amount are
   * recorded; size, entry and leverage never touch the chain.
   */
  open: ({owner, commitment, collateral}: {owner: string, commitment: u256, collateral: i128}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a get_price transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_price: (options?: MethodOptions) => Promise<AssembledTransaction<u256>>

  /**
   * Construct and simulate a liquidate transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Liquidate an underwater position. Anyone may call it, but only a valid
   * proof with solvent == 0 at the live oracle price succeeds. The
   * liquidator receives the collateral as a bounty.
   */
  liquidate: ({owner, liquidator, proof, pub_signals}: {owner: string, liquidator: string, proof: Proof, pub_signals: Array<u256>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a set_price transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Mock oracle: set the current mark price (scaled 1e6). A production
   * build reads this from a price feed such as Reflector.
   */
  set_price: ({price}: {price: u256}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a prove_solvent transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Prove the caller's hidden position is solvent at the current oracle
   * price. Reverts unless the proof verifies and its public signals match
   * the stored commitment, the live oracle price and solvent == 1.
   */
  prove_solvent: ({owner, proof, pub_signals}: {owner: string, proof: Proof, pub_signals: Array<u256>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<boolean>>>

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
      new ContractSpec([ "AAAAAAAAAEFTdG9yZSB0aGUgY2lyY3VpdCdzIHZlcmlmaWNhdGlvbiBrZXkuIENhbGxlZCBvbmNlIGF0IGRlcGxveSB0aW1lLgAAAAAAAARpbml0AAAAAQAAAAAAAAACdmsAAAAAB9AAAAAPVmVyaWZpY2F0aW9uS2V5AAAAAAA=",
        "AAAAAAAAAIFPcGVuIGEgcG9zaXRpb24uIE9ubHkgdGhlIFBvc2VpZG9uIGNvbW1pdG1lbnQgYW5kIGNvbGxhdGVyYWwgYW1vdW50IGFyZQpyZWNvcmRlZDsgc2l6ZSwgZW50cnkgYW5kIGxldmVyYWdlIG5ldmVyIHRvdWNoIHRoZSBjaGFpbi4AAAAAAAAEb3BlbgAAAAMAAAAAAAAABW93bmVyAAAAAAAAEwAAAAAAAAAKY29tbWl0bWVudAAAAAAADAAAAAAAAAAKY29sbGF0ZXJhbAAAAAAACwAAAAA=",
        "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAACAAAAAAAAAAOTm90SW5pdGlhbGl6ZWQAAAAAAAEAAAAAAAAAFU1hbGZvcm1lZFZlcmlmeWluZ0tleQAAAAAAAAIAAAAAAAAADEludmFsaWRQcm9vZgAAAAMAAAAAAAAAEkNvbW1pdG1lbnRNaXNtYXRjaAAAAAAABAAAAAAAAAAKU3RhbGVQcmljZQAAAAAABQAAAAAAAAAKTm90U29sdmVudAAAAAAABgAAAAAAAAAMU3RpbGxTb2x2ZW50AAAABwAAAAAAAAAKTm9Qb3NpdGlvbgAAAAAACA==",
        "AAAAAQAAAAAAAAAAAAAABVByb29mAAAAAAAAAwAAAAAAAAABYQAAAAAAA+4AAABgAAAAAAAAAAFiAAAAAAAD7gAAAMAAAAAAAAAAAWMAAAAAAAPuAAAAYA==",
        "AAAAAgAAAAAAAAAAAAAAB0RhdGFLZXkAAAAAAwAAAAAAAAAAAAAAAlZrAAAAAAAAAAAAAAAAAAVQcmljZQAAAAAAAAEAAAAAAAAAA1BvcwAAAAABAAAAEw==",
        "AAAAAQAAAAAAAAAAAAAACFBvc2l0aW9uAAAAAwAAAAAAAAAKY29sbGF0ZXJhbAAAAAAACwAAAAAAAAAKY29tbWl0bWVudAAAAAAADAAAAAAAAAAEb3BlbgAAAAE=",
        "AAAAAAAAAAAAAAAJZ2V0X3ByaWNlAAAAAAAAAAAAAAEAAAAM",
        "AAAAAAAAALVMaXF1aWRhdGUgYW4gdW5kZXJ3YXRlciBwb3NpdGlvbi4gQW55b25lIG1heSBjYWxsIGl0LCBidXQgb25seSBhIHZhbGlkCnByb29mIHdpdGggc29sdmVudCA9PSAwIGF0IHRoZSBsaXZlIG9yYWNsZSBwcmljZSBzdWNjZWVkcy4gVGhlCmxpcXVpZGF0b3IgcmVjZWl2ZXMgdGhlIGNvbGxhdGVyYWwgYXMgYSBib3VudHkuAAAAAAAACWxpcXVpZGF0ZQAAAAAAAAQAAAAAAAAABW93bmVyAAAAAAAAEwAAAAAAAAAKbGlxdWlkYXRvcgAAAAAAEwAAAAAAAAAFcHJvb2YAAAAAAAfQAAAABVByb29mAAAAAAAAAAAAAAtwdWJfc2lnbmFscwAAAAPqAAAADAAAAAEAAAPpAAAACwAAAAM=",
        "AAAAAAAAAHhNb2NrIG9yYWNsZTogc2V0IHRoZSBjdXJyZW50IG1hcmsgcHJpY2UgKHNjYWxlZCAxZTYpLiBBIHByb2R1Y3Rpb24KYnVpbGQgcmVhZHMgdGhpcyBmcm9tIGEgcHJpY2UgZmVlZCBzdWNoIGFzIFJlZmxlY3Rvci4AAAAJc2V0X3ByaWNlAAAAAAAAAQAAAAAAAAAFcHJpY2UAAAAAAAAMAAAAAA==",
        "AAAAAAAAAMhQcm92ZSB0aGUgY2FsbGVyJ3MgaGlkZGVuIHBvc2l0aW9uIGlzIHNvbHZlbnQgYXQgdGhlIGN1cnJlbnQgb3JhY2xlCnByaWNlLiBSZXZlcnRzIHVubGVzcyB0aGUgcHJvb2YgdmVyaWZpZXMgYW5kIGl0cyBwdWJsaWMgc2lnbmFscyBtYXRjaAp0aGUgc3RvcmVkIGNvbW1pdG1lbnQsIHRoZSBsaXZlIG9yYWNsZSBwcmljZSBhbmQgc29sdmVudCA9PSAxLgAAAA1wcm92ZV9zb2x2ZW50AAAAAAAAAwAAAAAAAAAFb3duZXIAAAAAAAATAAAAAAAAAAVwcm9vZgAAAAAAB9AAAAAFUHJvb2YAAAAAAAAAAAAAC3B1Yl9zaWduYWxzAAAAA+oAAAAMAAAAAQAAA+kAAAABAAAAAw==",
        "AAAAAQAAAAAAAAAAAAAAD1ZlcmlmaWNhdGlvbktleQAAAAAFAAAAAAAAAAVhbHBoYQAAAAAAA+4AAABgAAAAAAAAAARiZXRhAAAD7gAAAMAAAAAAAAAABWRlbHRhAAAAAAAD7gAAAMAAAAAAAAAABWdhbW1hAAAAAAAD7gAAAMAAAAAAAAAAAmljAAAAAAPqAAAD7gAAAGA=" ]),
      options
    )
  }
  public readonly fromJSON = {
    init: this.txFromJSON<null>,
        open: this.txFromJSON<null>,
        get_price: this.txFromJSON<u256>,
        liquidate: this.txFromJSON<Result<i128>>,
        set_price: this.txFromJSON<null>,
        prove_solvent: this.txFromJSON<Result<boolean>>
  }
}