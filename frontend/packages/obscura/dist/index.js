import { Buffer } from "buffer";
import { Client as ContractClient, Spec as ContractSpec, } from "@stellar/stellar-sdk/contract";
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
};
export const Errors = {
    1: { message: "NotInitialized" },
    2: { message: "MalformedVerifyingKey" },
    3: { message: "InvalidProof" },
    4: { message: "CommitmentMismatch" },
    5: { message: "StalePrice" },
    6: { message: "NotSolvent" },
    7: { message: "StillSolvent" },
    8: { message: "NoPosition" }
};
export class Client extends ContractClient {
    options;
    static async deploy(
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options) {
        return ContractClient.deploy(null, options);
    }
    constructor(options) {
        super(new ContractSpec(["AAAAAAAAAEFTdG9yZSB0aGUgY2lyY3VpdCdzIHZlcmlmaWNhdGlvbiBrZXkuIENhbGxlZCBvbmNlIGF0IGRlcGxveSB0aW1lLgAAAAAAAARpbml0AAAAAQAAAAAAAAACdmsAAAAAB9AAAAAPVmVyaWZpY2F0aW9uS2V5AAAAAAA=",
            "AAAAAAAAAIFPcGVuIGEgcG9zaXRpb24uIE9ubHkgdGhlIFBvc2VpZG9uIGNvbW1pdG1lbnQgYW5kIGNvbGxhdGVyYWwgYW1vdW50IGFyZQpyZWNvcmRlZDsgc2l6ZSwgZW50cnkgYW5kIGxldmVyYWdlIG5ldmVyIHRvdWNoIHRoZSBjaGFpbi4AAAAAAAAEb3BlbgAAAAMAAAAAAAAABW93bmVyAAAAAAAAEwAAAAAAAAAKY29tbWl0bWVudAAAAAAADAAAAAAAAAAKY29sbGF0ZXJhbAAAAAAACwAAAAA=",
            "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAACAAAAAAAAAAOTm90SW5pdGlhbGl6ZWQAAAAAAAEAAAAAAAAAFU1hbGZvcm1lZFZlcmlmeWluZ0tleQAAAAAAAAIAAAAAAAAADEludmFsaWRQcm9vZgAAAAMAAAAAAAAAEkNvbW1pdG1lbnRNaXNtYXRjaAAAAAAABAAAAAAAAAAKU3RhbGVQcmljZQAAAAAABQAAAAAAAAAKTm90U29sdmVudAAAAAAABgAAAAAAAAAMU3RpbGxTb2x2ZW50AAAABwAAAAAAAAAKTm9Qb3NpdGlvbgAAAAAACA==",
            "AAAAAQAAAAAAAAAAAAAABVByb29mAAAAAAAAAwAAAAAAAAABYQAAAAAAA+4AAABgAAAAAAAAAAFiAAAAAAAD7gAAAMAAAAAAAAAAAWMAAAAAAAPuAAAAYA==",
            "AAAAAgAAAAAAAAAAAAAAB0RhdGFLZXkAAAAAAwAAAAAAAAAAAAAAAlZrAAAAAAAAAAAAAAAAAAVQcmljZQAAAAAAAAEAAAAAAAAAA1BvcwAAAAABAAAAEw==",
            "AAAAAQAAAAAAAAAAAAAACFBvc2l0aW9uAAAAAwAAAAAAAAAKY29sbGF0ZXJhbAAAAAAACwAAAAAAAAAKY29tbWl0bWVudAAAAAAADAAAAAAAAAAEb3BlbgAAAAE=",
            "AAAAAAAAAAAAAAAJZ2V0X3ByaWNlAAAAAAAAAAAAAAEAAAAM",
            "AAAAAAAAALVMaXF1aWRhdGUgYW4gdW5kZXJ3YXRlciBwb3NpdGlvbi4gQW55b25lIG1heSBjYWxsIGl0LCBidXQgb25seSBhIHZhbGlkCnByb29mIHdpdGggc29sdmVudCA9PSAwIGF0IHRoZSBsaXZlIG9yYWNsZSBwcmljZSBzdWNjZWVkcy4gVGhlCmxpcXVpZGF0b3IgcmVjZWl2ZXMgdGhlIGNvbGxhdGVyYWwgYXMgYSBib3VudHkuAAAAAAAACWxpcXVpZGF0ZQAAAAAAAAQAAAAAAAAABW93bmVyAAAAAAAAEwAAAAAAAAAKbGlxdWlkYXRvcgAAAAAAEwAAAAAAAAAFcHJvb2YAAAAAAAfQAAAABVByb29mAAAAAAAAAAAAAAtwdWJfc2lnbmFscwAAAAPqAAAADAAAAAEAAAPpAAAACwAAAAM=",
            "AAAAAAAAAHhNb2NrIG9yYWNsZTogc2V0IHRoZSBjdXJyZW50IG1hcmsgcHJpY2UgKHNjYWxlZCAxZTYpLiBBIHByb2R1Y3Rpb24KYnVpbGQgcmVhZHMgdGhpcyBmcm9tIGEgcHJpY2UgZmVlZCBzdWNoIGFzIFJlZmxlY3Rvci4AAAAJc2V0X3ByaWNlAAAAAAAAAQAAAAAAAAAFcHJpY2UAAAAAAAAMAAAAAA==",
            "AAAAAAAAAMhQcm92ZSB0aGUgY2FsbGVyJ3MgaGlkZGVuIHBvc2l0aW9uIGlzIHNvbHZlbnQgYXQgdGhlIGN1cnJlbnQgb3JhY2xlCnByaWNlLiBSZXZlcnRzIHVubGVzcyB0aGUgcHJvb2YgdmVyaWZpZXMgYW5kIGl0cyBwdWJsaWMgc2lnbmFscyBtYXRjaAp0aGUgc3RvcmVkIGNvbW1pdG1lbnQsIHRoZSBsaXZlIG9yYWNsZSBwcmljZSBhbmQgc29sdmVudCA9PSAxLgAAAA1wcm92ZV9zb2x2ZW50AAAAAAAAAwAAAAAAAAAFb3duZXIAAAAAAAATAAAAAAAAAAVwcm9vZgAAAAAAB9AAAAAFUHJvb2YAAAAAAAAAAAAAC3B1Yl9zaWduYWxzAAAAA+oAAAAMAAAAAQAAA+kAAAABAAAAAw==",
            "AAAAAQAAAAAAAAAAAAAAD1ZlcmlmaWNhdGlvbktleQAAAAAFAAAAAAAAAAVhbHBoYQAAAAAAA+4AAABgAAAAAAAAAARiZXRhAAAD7gAAAMAAAAAAAAAABWRlbHRhAAAAAAAD7gAAAMAAAAAAAAAABWdhbW1hAAAAAAAD7gAAAMAAAAAAAAAAAmljAAAAAAPqAAAD7gAAAGA="]), options);
        this.options = options;
    }
    fromJSON = {
        init: (this.txFromJSON),
        open: (this.txFromJSON),
        get_price: (this.txFromJSON),
        liquidate: (this.txFromJSON),
        set_price: (this.txFromJSON),
        prove_solvent: (this.txFromJSON)
    };
}
