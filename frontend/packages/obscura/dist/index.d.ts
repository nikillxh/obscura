import { Buffer } from "buffer";
import { AssembledTransaction, Client as ContractClient, ClientOptions as ContractClientOptions, MethodOptions, Result } from "@stellar/stellar-sdk/contract";
import type { i128, u256 } from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";
export declare const networks: {
    readonly testnet: {
        readonly networkPassphrase: "Test SDF Network ; September 2015";
        readonly contractId: "CCKPXUVDZYB4W5ECJUSOYTEV7DAKFOZNFHTZ6FY36HVNJAIAZZEGR3RH";
    };
};
export declare const Errors: {
    1: {
        message: string;
    };
    2: {
        message: string;
    };
    3: {
        message: string;
    };
    4: {
        message: string;
    };
    5: {
        message: string;
    };
    6: {
        message: string;
    };
    7: {
        message: string;
    };
    8: {
        message: string;
    };
};
export interface Proof {
    a: Buffer;
    b: Buffer;
    c: Buffer;
}
export type DataKey = {
    tag: "Vk";
    values: void;
} | {
    tag: "Price";
    values: void;
} | {
    tag: "Pos";
    values: readonly [string];
};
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
    init: ({ vk }: {
        vk: VerificationKey;
    }, options?: MethodOptions) => Promise<AssembledTransaction<null>>;
    /**
     * Construct and simulate a open transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     * Open a position. Only the Poseidon commitment and collateral amount are
     * recorded; size, entry and leverage never touch the chain.
     */
    open: ({ owner, commitment, collateral }: {
        owner: string;
        commitment: u256;
        collateral: i128;
    }, options?: MethodOptions) => Promise<AssembledTransaction<null>>;
    /**
     * Construct and simulate a get_price transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     */
    get_price: (options?: MethodOptions) => Promise<AssembledTransaction<u256>>;
    /**
     * Construct and simulate a liquidate transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     * Liquidate an underwater position. Anyone may call it, but only a valid
     * proof with solvent == 0 at the live oracle price succeeds. The
     * liquidator receives the collateral as a bounty.
     */
    liquidate: ({ owner, liquidator, proof, pub_signals }: {
        owner: string;
        liquidator: string;
        proof: Proof;
        pub_signals: Array<u256>;
    }, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>;
    /**
     * Construct and simulate a set_price transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     * Mock oracle: set the current mark price (scaled 1e6). A production
     * build reads this from a price feed such as Reflector.
     */
    set_price: ({ price }: {
        price: u256;
    }, options?: MethodOptions) => Promise<AssembledTransaction<null>>;
    /**
     * Construct and simulate a prove_solvent transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     * Prove the caller's hidden position is solvent at the current oracle
     * price. Reverts unless the proof verifies and its public signals match
     * the stored commitment, the live oracle price and solvent == 1.
     */
    prove_solvent: ({ owner, proof, pub_signals }: {
        owner: string;
        proof: Proof;
        pub_signals: Array<u256>;
    }, options?: MethodOptions) => Promise<AssembledTransaction<Result<boolean>>>;
}
export declare class Client extends ContractClient {
    readonly options: ContractClientOptions;
    static deploy<T = Client>(
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions & Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
    }): Promise<AssembledTransaction<T>>;
    constructor(options: ContractClientOptions);
    readonly fromJSON: {
        init: (json: string) => AssembledTransaction<null>;
        open: (json: string) => AssembledTransaction<null>;
        get_price: (json: string) => AssembledTransaction<bigint>;
        liquidate: (json: string) => AssembledTransaction<Result<bigint, import("@stellar/stellar-sdk/contract").ErrorMessage>>;
        set_price: (json: string) => AssembledTransaction<null>;
        prove_solvent: (json: string) => AssembledTransaction<Result<boolean, import("@stellar/stellar-sdk/contract").ErrorMessage>>;
    };
}
