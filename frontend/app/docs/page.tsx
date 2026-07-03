import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Docs / Obscura",
  description: "How to trade confidential perpetuals on Obscura.",
};

const nav = [
  { id: "overview", label: "Overview" },
  { id: "how", label: "How it works" },
  { id: "start", label: "Getting started" },
  { id: "steps", label: "Trading steps" },
  { id: "panels", label: "The panels" },
  { id: "onchain", label: "What goes on-chain" },
  { id: "faq", label: "FAQ" },
];

// User-facing guide: sticky section nav plus overview, how-it-works, steps, and FAQ.
export default function DocsPage() {
  return (
    <div className="app">
      <div className="docs">
        <header>
          <h1>
            USER <span className="accent">GUIDE</span>
          </h1>
          <p className="lead">
            Obscura lets you trade leverage while keeping your size, entry and collateral private.
            The network only ever sees a commitment and a single proven bit: solvent or not. Here is
            how to use it, end to end, on Stellar testnet.
          </p>
        </header>

        <div className="docwrap">
          <aside className="docnav">
            {nav.map((n) => (
              <a key={n.id} href={`#${n.id}`}>
                {n.label}
              </a>
            ))}
          </aside>

          <div className="doccontent">
            <section id="overview">
              <h2>Overview</h2>
              <div className="doccard">
                <div className="cell">
                  <h3>Private positions</h3>
                  <p>Your size, entry and collateral stay in your browser. Only a Poseidon commitment is stored on-chain.</p>
                </div>
                <div className="cell">
                  <h3>Provable solvency</h3>
                  <p>A zero-knowledge proof shows you are above maintenance margin without revealing any number behind it.</p>
                </div>
                <div className="cell">
                  <h3>Fair liquidation</h3>
                  <p>Anyone can liquidate, but only with a valid proof that you are underwater at the live oracle price.</p>
                </div>
                <div className="cell">
                  <h3>On Stellar</h3>
                  <p>Proofs are verified by a Soroban contract using native BLS12-381 pairing. No trusted operator.</p>
                </div>
              </div>
            </section>

            <section id="how">
              <h2>How it works</h2>
              <p>
                Everything sensitive happens in your browser. Only a proof and its public signals
                are signed with Freighter and sent to the contract.
              </p>
              <div className="flow">
                <span className="node">Your inputs (private)</span>
                <span className="arrow">&#8594;</span>
                <span className="node">Browser proof (snarkjs)</span>
                <span className="arrow">&#8594;</span>
                <span className="node">Freighter signs</span>
                <span className="arrow">&#8594;</span>
                <span className="node">Soroban verifies (BLS12-381)</span>
                <span className="arrow">&#8594;</span>
                <span className="node accent-node">1 bit on-chain</span>
              </div>
            </section>

            <section id="start">
              <h2>Getting started</h2>
              <p>
                <b>1. Install Freighter.</b> Obscura signs transactions with the{" "}
                <a className="txlink" href="https://www.freighter.app/" target="_blank" rel="noreferrer">Freighter</a>{" "}
                browser wallet. Add it and create an account.
              </p>
              <p>
                <b>2. Switch to Testnet.</b> In Freighter, set the network to Test Net so signatures
                target the deployed test contract.
              </p>
              <p>
                <b>3. Fund your account.</b> Get free test XLM from{" "}
                <a className="txlink" href="https://friendbot.stellar.org/" target="_blank" rel="noreferrer">Friendbot</a>{" "}
                so you can pay transaction fees.
              </p>
            </section>

            <section id="steps">
              <h2>Trading in five steps</h2>
              <div className="steps">
                <div className="step">
                  <span className="n" />
                  <div>
                    <h3>Connect your wallet</h3>
                    <p>Click Connect Wallet on the Trade page and approve Freighter. This is the account that owns your position.</p>
                  </div>
                </div>
                <div className="step">
                  <span className="n" />
                  <div>
                    <h3>Enter your position</h3>
                    <p>Set size, entry price, collateral and maintenance margin with the steppers. These values never leave your device.</p>
                  </div>
                </div>
                <div className="step">
                  <span className="n" />
                  <div>
                    <h3>Open the position</h3>
                    <p>A commitment to your inputs is built in-browser and stored on-chain via a signed transaction. The On-Chain View shows the hash and redacted fields.</p>
                  </div>
                </div>
                <div className="step">
                  <span className="n" />
                  <div>
                    <h3>Prove solvency</h3>
                    <p>Generate a proof that your equity is above maintenance margin at the current mark. It sets the oracle price and calls the contract, which verifies the proof and records a single bit. You get a real transaction link.</p>
                  </div>
                </div>
                <div className="step">
                  <span className="n" />
                  <div>
                    <h3>Watch the market</h3>
                    <p>Drag the mark below your liquidation level. A solvency proof now fails on-chain, and anyone can submit a liquidation proof to close the position.</p>
                  </div>
                </div>
              </div>
            </section>

            <section id="panels">
              <h2>The panels</h2>
              <p><b>Market</b> shows the OBSCURA-PERP candles. The last candle tracks the mark price, with your entry and estimated liquidation drawn as lines.</p>
              <p><b>Your Position</b> is private and local. Everything you type stays in the browser and feeds the proof.</p>
              <p><b>On-Chain View</b> is what the network stores: the commitment, redacted position fields, the proven solvency bit, and the transaction link.</p>
              <p><b>Liquidation Engine</b> is permissionless. Move the price slider to simulate the oracle and test what a liquidator could prove.</p>
            </section>

            <section id="onchain">
              <h2>What goes on-chain</h2>
              <p>The contract only ever receives and stores:</p>
              <div className="doccard">
                <div className="cell">
                  <h3>Commitment</h3>
                  <p>A Poseidon hash of your position. Reveals nothing about the values inside it.</p>
                </div>
                <div className="cell">
                  <h3>Oracle price</h3>
                  <p>The mark price the proof was made against, which the contract checks matches its oracle.</p>
                </div>
                <div className="cell">
                  <h3>The proof</h3>
                  <p>A Groth16 proof over BLS12-381, verified with Stellar native pairing host functions.</p>
                </div>
                <div className="cell">
                  <h3>One bit</h3>
                  <p>Solvent or not. Size, entry and collateral are never transmitted or stored.</p>
                </div>
              </div>
            </section>

            <section id="faq">
              <h2>FAQ</h2>
              <div className="faq">
                <details>
                  <summary>Can anyone see my position size?</summary>
                  <p>No. Size, entry and collateral are used only to build the proof in your browser. The chain stores a commitment, not the values.</p>
                </details>
                <details>
                  <summary>What does the contract actually check?</summary>
                  <p>It verifies the Groth16 proof against the public inputs (commitment, oracle price, maintenance rate) and reads the proven solvency bit. If the proof is invalid or the bit is wrong, the transaction reverts.</p>
                </details>
                <details>
                  <summary>Why do I sign twice for prove and liquidate?</summary>
                  <p>Each action first sets the oracle price and then submits the proof, and every on-chain call is its own signed transaction. So those actions produce two Freighter prompts.</p>
                </details>
                <details>
                  <summary>How can I be liquidated if my numbers are hidden?</summary>
                  <p>A liquidator submits a proof that, at the current oracle price, your equity falls below maintenance margin. The proof is bound to your commitment, so it only works against your real position.</p>
                </details>
                <details>
                  <summary>Where does proving happen?</summary>
                  <p>Entirely in your browser using snarkjs. Nothing is sent to a server. Only the resulting proof and its public signals go on-chain.</p>
                </details>
                <details>
                  <summary>Is this real money?</summary>
                  <p>No. This runs on Stellar testnet with test XLM. The candles are a synthetic market for the demo.</p>
                </details>
              </div>
            </section>

            <section id="ready">
              <h2>Ready?</h2>
              <p>
                Head to the{" "}
                <Link href="/" className="txlink">Trade</Link> page, connect Freighter, and open your
                first confidential position.
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
