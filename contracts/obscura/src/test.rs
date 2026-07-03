#![cfg(test)]
extern crate std;

use ark_bls12_381::{Fq, Fq2};
use ark_ff::{BigInteger, PrimeField};
use ark_serialize::CanonicalSerialize;
use core::str::FromStr;
use soroban_sdk::{
    crypto::bls12_381::{G1Affine, G2Affine, G1_SERIALIZED_SIZE, G2_SERIALIZED_SIZE},
    testutils::Address as _,
    Address, Bytes, Env, U256, Vec,
};

use crate::testdata::{G1c, G2c, ProofData, LIQ, SOLVENT, VK};
use crate::{Error, Obscura, ObscuraClient, Proof, VerificationKey};

// Build a Soroban G1 point from decimal (x, y) test coordinates.
fn g1(env: &Env, c: &G1c) -> G1Affine {
    let p = ark_bls12_381::G1Affine::new(Fq::from_str(c.x).unwrap(), Fq::from_str(c.y).unwrap());
    let mut buf = [0u8; G1_SERIALIZED_SIZE];
    p.serialize_uncompressed(&mut buf[..]).unwrap();
    G1Affine::from_array(env, &buf)
}

// Build a Soroban G2 point from decimal Fp2 test coordinates.
fn g2(env: &Env, c: &G2c) -> G2Affine {
    let x = Fq2::new(Fq::from_str(c.x0).unwrap(), Fq::from_str(c.x1).unwrap());
    let y = Fq2::new(Fq::from_str(c.y0).unwrap(), Fq::from_str(c.y1).unwrap());
    let p = ark_bls12_381::G2Affine::new(x, y);
    let mut buf = [0u8; G2_SERIALIZED_SIZE];
    p.serialize_uncompressed(&mut buf[..]).unwrap();
    G2Affine::from_array(env, &buf)
}

// Parse a decimal field element into a big-endian U256 public signal.
fn u256(env: &Env, dec: &str) -> U256 {
    let f = ark_bls12_381::Fr::from_str(dec).unwrap();
    let mut be = f.into_bigint().to_bytes_be(); // canonical big-endian
    let mut b32 = [0u8; 32];
    b32[32 - be.len()..].copy_from_slice(&be);
    be.clear();
    U256::from_be_bytes(env, &Bytes::from_slice(env, &b32))
}

// Assemble the verification key from the generated test constants.
fn vk(env: &Env) -> VerificationKey {
    let mut ic = Vec::new(env);
    for c in VK.ic {
        ic.push_back(g1(env, c));
    }
    VerificationKey {
        alpha: g1(env, &VK.alpha),
        beta: g2(env, &VK.beta),
        gamma: g2(env, &VK.gamma),
        delta: g2(env, &VK.delta),
        ic,
    }
}

// Convert a stored proof's coordinates into a contract Proof.
fn proof(env: &Env, p: &ProofData) -> Proof {
    Proof { a: g1(env, &p.a), b: g2(env, &p.b), c: g1(env, &p.c) }
}

// Convert a proof's public signals into the contract's Vec<U256>.
fn signals(env: &Env, p: &ProofData) -> Vec<U256> {
    let mut v = Vec::new(env);
    for s in p.pub_signals {
        v.push_back(u256(env, s));
    }
    v
}

// SOLVENT.pub_signals = [commitment, 1, price, mmr]; LIQ shares the commitment.
fn commitment(env: &Env) -> U256 {
    u256(env, SOLVENT.pub_signals[0])
}
fn price(env: &Env) -> U256 {
    u256(env, SOLVENT.pub_signals[2])
}

// Register the contract, store the VK, and open a position for a fresh owner.
fn setup(env: &Env) -> (ObscuraClient<'_>, Address) {
    env.mock_all_auths();
    let client = ObscuraClient::new(env, &env.register(Obscura {}, ()));
    client.init(&vk(env));
    let owner = Address::generate(env);
    client.open(&owner, &commitment(env), &1_000_000_000i128);
    (client, owner)
}

#[test]
fn solvent_proof_verifies() {
    let env = Env::default();
    let (client, owner) = setup(&env);
    client.set_price(&price(&env)); // solvent case price
    assert_eq!(client.prove_solvent(&owner, &proof(&env, &SOLVENT), &signals(&env, &SOLVENT)), true);
}

#[test]
fn liquidation_pays_bounty() {
    let env = Env::default();
    let (client, owner) = setup(&env);
    // LIQ proof was generated at the crash price stored in its own signals.
    client.set_price(&u256(&env, LIQ.pub_signals[2]));
    let liquidator = Address::generate(&env);
    let bounty = client.liquidate(&owner, &liquidator, &proof(&env, &LIQ), &signals(&env, &LIQ));
    assert_eq!(bounty, 1_000_000_000i128);
}

#[test]
fn solvent_rejected_when_liquidatable() {
    let env = Env::default();
    let (client, owner) = setup(&env);
    client.set_price(&u256(&env, LIQ.pub_signals[2]));
    // A liquidatable proof (solvent==0) must not pass prove_solvent.
    let res = client.try_prove_solvent(&owner, &proof(&env, &LIQ), &signals(&env, &LIQ));
    assert_eq!(res, Err(Ok(Error::NotSolvent)));
}

#[test]
fn liquidate_rejected_when_solvent() {
    let env = Env::default();
    let (client, owner) = setup(&env);
    client.set_price(&price(&env));
    let liquidator = Address::generate(&env);
    let res = client.try_liquidate(&owner, &liquidator, &proof(&env, &SOLVENT), &signals(&env, &SOLVENT));
    assert_eq!(res, Err(Ok(Error::StillSolvent)));
}

// Emit build/payload.json (hex-encoded VK + proof points, decimal signals) so
// the deploy/invoke bash scripts can pass them to `stellar contract invoke`.
// Run with: cargo test dump_payload -- --ignored --nocapture
#[test]
#[ignore]
fn dump_payload() {
    use std::string::{String, ToString};
    use std::vec::Vec as V;
    let env = Env::default();
    let hx = |b: &[u8]| -> String {
        let mut s = String::new();
        for x in b {
            s.push_str(&std::format!("{:02x}", x));
        }
        s
    };
    let g1h = |c: &G1c| hx(&g1(&env, c).to_array());
    let g2h = |c: &G2c| hx(&g2(&env, c).to_array());
    let ic: V<String> = VK.ic.iter().map(|c| std::format!("\"{}\"", g1h(c))).collect();
    let proof_json = |p: &ProofData| {
        let sigs: V<String> = p.pub_signals.iter().map(|s| std::format!("\"{}\"", s)).collect();
        std::format!(
            "{{\"a\":\"{}\",\"b\":\"{}\",\"c\":\"{}\",\"signals\":[{}]}}",
            g1h(&p.a),
            g2h(&p.b),
            g1h(&p.c),
            sigs.join(",")
        )
    };
    let json = std::format!(
        "{{\"vk\":{{\"alpha\":\"{}\",\"beta\":\"{}\",\"gamma\":\"{}\",\"delta\":\"{}\",\"ic\":[{}]}},\"solvent\":{},\"liq\":{},\"solvent_price\":\"{}\",\"liq_price\":\"{}\",\"commitment\":\"{}\"}}",
        g1h(&VK.alpha),
        g2h(&VK.beta),
        g2h(&VK.gamma),
        g2h(&VK.delta),
        ic.join(","),
        proof_json(&SOLVENT),
        proof_json(&LIQ),
        SOLVENT.pub_signals[2].to_string(),
        LIQ.pub_signals[2].to_string(),
        SOLVENT.pub_signals[0].to_string(),
    );
    let path = std::format!("{}/../../build/payload.json", env!("CARGO_MANIFEST_DIR"));
    std::fs::write(&path, json).unwrap();
    std::println!("wrote {path}");
}

#[test]
fn wrong_oracle_price_rejected() {
    let env = Env::default();
    let (client, owner) = setup(&env);
    client.set_price(&u256(&env, "9999000000")); // oracle disagrees with the proof
    let res = client.try_prove_solvent(&owner, &proof(&env, &SOLVENT), &signals(&env, &SOLVENT));
    assert_eq!(res, Err(Ok(Error::StalePrice)));
}
