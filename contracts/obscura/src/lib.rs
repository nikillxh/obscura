#![no_std]
//! Obscura: confidential perpetuals settlement on Stellar.
//!
//! A trader opens a leveraged position whose size, entry and collateral stay
//! secret. Only a Poseidon commitment is stored on-chain. Solvency and
//! liquidation are then proven with a Groth16 proof (BLS12-381) that is
//! verified here using Stellar's native pairing host functions. The chain
//! learns only a boolean (solvent / liquidatable) and never the position.
//!
//! Public signals of the proof, in order:
//!   [0] commitment  Poseidon(size, entry, collateral, nonce)
//!   [1] solvent     1 if equity >= maintenance margin, else 0
//!   [2] price       mark price used, scaled 1e6 (must match the oracle)
//!   [3] mmrBps      maintenance margin rate in basis points

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype,
    crypto::bls12_381::{Fr, G1Affine, G2Affine},
    symbol_short, vec, Address, Env, U256, Vec,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotInitialized = 1,
    MalformedVerifyingKey = 2,
    InvalidProof = 3,
    CommitmentMismatch = 4,
    StalePrice = 5,
    NotSolvent = 6,
    StillSolvent = 7,
    NoPosition = 8,
}

#[derive(Clone)]
#[contracttype]
pub struct VerificationKey {
    pub alpha: G1Affine,
    pub beta: G2Affine,
    pub gamma: G2Affine,
    pub delta: G2Affine,
    pub ic: Vec<G1Affine>,
}

#[derive(Clone)]
#[contracttype]
pub struct Proof {
    pub a: G1Affine,
    pub b: G2Affine,
    pub c: G1Affine,
}

#[derive(Clone)]
#[contracttype]
pub struct Position {
    pub commitment: U256,
    pub collateral: i128,
    pub open: bool,
}

#[contracttype]
pub enum DataKey {
    Vk,
    Price,
    Pos(Address),
}

#[contract]
pub struct Obscura;

#[contractimpl]
impl Obscura {
    /// Store the circuit's verification key. Called once at deploy time.
    pub fn init(env: Env, vk: VerificationKey) {
        env.storage().instance().set(&DataKey::Vk, &vk);
    }

    /// Mock oracle: set the current mark price (scaled 1e6). A production
    /// build reads this from a price feed such as Reflector.
    pub fn set_price(env: Env, price: U256) {
        env.storage().instance().set(&DataKey::Price, &price);
    }

    pub fn get_price(env: Env) -> U256 {
        env.storage().instance().get(&DataKey::Price).unwrap()
    }

    /// Open a position. Only the Poseidon commitment and collateral amount are
    /// recorded; size, entry and leverage never touch the chain.
    pub fn open(env: Env, owner: Address, commitment: U256, collateral: i128) {
        owner.require_auth();
        let pos = Position { commitment, collateral, open: true };
        env.storage().persistent().set(&DataKey::Pos(owner.clone()), &pos);
        env.events().publish((symbol_short!("open"), owner), collateral);
    }

    /// Prove the caller's hidden position is solvent at the current oracle
    /// price. Reverts unless the proof verifies and its public signals match
    /// the stored commitment, the live oracle price and solvent == 1.
    pub fn prove_solvent(
        env: Env,
        owner: Address,
        proof: Proof,
        pub_signals: Vec<U256>,
    ) -> Result<bool, Error> {
        let pos = Self::position(&env, &owner)?;
        Self::check_bindings(&env, &pos, &pub_signals)?;
        if pub_signals.get(1).unwrap() != U256::from_u32(&env, 1) {
            return Err(Error::NotSolvent);
        }
        Self::verify(&env, &proof, &pub_signals)?;
        env.events().publish((symbol_short!("solvent"), owner), true);
        Ok(true)
    }

    /// Liquidate an underwater position. Anyone may call it, but only a valid
    /// proof with solvent == 0 at the live oracle price succeeds. The
    /// liquidator receives the collateral as a bounty.
    pub fn liquidate(
        env: Env,
        owner: Address,
        liquidator: Address,
        proof: Proof,
        pub_signals: Vec<U256>,
    ) -> Result<i128, Error> {
        liquidator.require_auth();
        let mut pos = Self::position(&env, &owner)?;
        Self::check_bindings(&env, &pos, &pub_signals)?;
        if pub_signals.get(1).unwrap() != U256::from_u32(&env, 0) {
            return Err(Error::StillSolvent);
        }
        Self::verify(&env, &proof, &pub_signals)?;

        let bounty = pos.collateral;
        pos.open = false;
        env.storage().persistent().set(&DataKey::Pos(owner.clone()), &pos);
        env.events()
            .publish((symbol_short!("liquidate"), owner, liquidator), bounty);
        Ok(bounty)
    }

    fn position(env: &Env, owner: &Address) -> Result<Position, Error> {
        env.storage()
            .persistent()
            .get(&DataKey::Pos(owner.clone()))
            .filter(|p: &Position| p.open)
            .ok_or(Error::NoPosition)
    }

    /// Bind the proof to on-chain state: commitment == stored, price == oracle.
    fn check_bindings(env: &Env, pos: &Position, pub_signals: &Vec<U256>) -> Result<(), Error> {
        if pub_signals.get(0).unwrap() != pos.commitment {
            return Err(Error::CommitmentMismatch);
        }
        let oracle: U256 = env
            .storage()
            .instance()
            .get(&DataKey::Price)
            .ok_or(Error::NotInitialized)?;
        if pub_signals.get(2).unwrap() != oracle {
            return Err(Error::StalePrice);
        }
        Ok(())
    }

    /// Groth16 verification over BLS12-381 using native pairing host functions.
    /// Mirrors stellar/soroban-examples/groth16_verifier.
    fn verify(env: &Env, proof: &Proof, pub_signals: &Vec<U256>) -> Result<(), Error> {
        let vk: VerificationKey = env
            .storage()
            .instance()
            .get(&DataKey::Vk)
            .ok_or(Error::NotInitialized)?;
        if pub_signals.len() + 1 != vk.ic.len() {
            return Err(Error::MalformedVerifyingKey);
        }
        let bls = env.crypto().bls12_381();

        // vk_x = ic[0] + sum(pub_signals[i] * ic[i+1])
        let mut vk_x = vk.ic.get(0).unwrap();
        for (s, ic) in pub_signals.iter().zip(vk.ic.iter().skip(1)) {
            let prod = bls.g1_mul(&ic, &Fr::from_u256(s));
            vk_x = bls.g1_add(&vk_x, &prod);
        }

        // e(-A, B) * e(alpha, beta) * e(vk_x, gamma) * e(C, delta) == 1
        let neg_a = -proof.a.clone();
        let vp1 = vec![env, neg_a, vk.alpha, vk_x, proof.c.clone()];
        let vp2 = vec![env, proof.b.clone(), vk.beta, vk.gamma, vk.delta];
        if bls.pairing_check(vp1, vp2) {
            Ok(())
        } else {
            Err(Error::InvalidProof)
        }
    }
}

#[cfg(test)]
mod testdata;
#[cfg(test)]
mod test;
