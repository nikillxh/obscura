"use client";

import { useEffect, useMemo, useState } from "react";
import { economics, proveMargin, type Position, type ProofResult } from "@/lib/zk";
import { connectWallet, currentAddress } from "@/lib/wallet";
import { onChain, explorerTx } from "@/lib/contract";
import Chart from "@/components/Chart";

const DEFAULT_POS: Position = {
  size: 2,
  entry: 3000,
  collateral: 1000,
  nonce: 12345,
  mmrBps: 500,
};

type Status = "none" | "solvent" | "liquidatable";

interface LogItem {
  t: string;
  kind: "info" | "ok" | "warn" | "zk";
  href?: string;
}

// Middle-truncate long strings (addresses, hashes) as head...tail.
const short = (s: string, head = 10, tail = 6) =>
  s.length > head + tail ? `${s.slice(0, head)}...${s.slice(-tail)}` : s;

const fmt = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 0 }); // human-readable number

const round4 = (n: number) => Number(n.toFixed(4)); // kill float dust from stepper math

// Pull a readable message out of any thrown error and cap its length for the log.
const errMsg = (e: unknown) => {
  const m = (e as Error)?.message ?? String(e);
  return m.length > 160 ? m.slice(0, 157) + "..." : m;
};

// The trade page: private inputs + browser proving on the left, on-chain view and liquidation on the right.
export default function TradePage() {
  const [pos, setPos] = useState<Position>(DEFAULT_POS);
  const [mark, setMark] = useState(3142);
  const [opened, setOpened] = useState(false);
  const [commitment, setCommitment] = useState<string | null>(null);
  const [proof, setProof] = useState<ProofResult | null>(null);
  const [status, setStatus] = useState<Status>("none");
  const [liquidated, setLiquidated] = useState(false);
  const [busy, setBusy] = useState<null | string>(null);
  const [wallet, setWallet] = useState<string | null>(null);
  const [proofTx, setProofTx] = useState<string | null>(null);
  const [log, setLog] = useState<LogItem[]>([]);

  const eco = useMemo(() => economics(pos, mark), [pos, mark]);

  useEffect(() => {
    currentAddress().then((a) => a && setWallet(a));
  }, []);

  // Prepend an entry to the activity log (kept to the last 8).
  const say = (t: string, kind: LogItem["kind"] = "info", href?: string) =>
    setLog((l) => [{ t, kind, href }, ...l].slice(0, 8));

  // Update one position field and clear any stale proof/status (inputs changed).
  const setNum = (k: keyof Position) => (n: number) => {
    setPos((p) => ({ ...p, [k]: n }));
    setStatus("none");
    setProof(null);
    setProofTx(null);
  };

  // Ask Freighter for the address; log success or the failure reason.
  const connect = async () => {
    try {
      const addr = await connectWallet();
      setWallet(addr);
      say(`wallet connected ${short(addr, 6, 4)}`, "info");
      return addr;
    } catch (e) {
      say(errMsg(e), "warn");
      return null;
    }
  };

  // Connect if needed, prove the commitment in-browser, then store it on-chain.
  const openPosition = async () => {
    let w = wallet;
    if (!w) {
      w = await connect();
      if (!w) return;
    }
    setBusy("open");
    say("generating position commitment...", "zk");
    try {
      const r = await proveMargin(pos, mark);
      setCommitment(r.commitment);
      say("opening position on Stellar (sign in Freighter)...", "zk");
      const hash = await onChain(w).open(r.commitment, pos.collateral);
      setOpened(true);
      setLiquidated(false);
      setStatus("none");
      setProof(null);
      setProofTx(null);
      say(`position opened. commitment ${short(r.commitment)} stored on-chain`, "ok", hash ? explorerTx(hash) : undefined);
    } catch (e) {
      say(`open failed: ${errMsg(e)}`, "warn");
    } finally {
      setBusy(null);
    }
  };

  // Prove solvency in-browser; if solvent, verify it on-chain, otherwise flag as liquidatable.
  const proveSolvency = async () => {
    if (!wallet || !opened) return;
    setBusy("solvent");
    say("proving solvency in-browser (Groth16 / BLS12-381)...", "zk");
    try {
      const r = await proveMargin(pos, mark);
      setProof(r);
      setProofTx(null);
      if (commitment && r.commitment !== commitment) {
        say("commitment changed - position differs from the one on-chain", "warn");
      }
      if (r.solvent) {
        say("submitting proof to Stellar (set price, then verify)...", "zk");
        await onChain(wallet).setPrice(mark);
        const hash = await onChain(wallet).proveSolvent(r.proof, r.publicSignals);
        setStatus("solvent");
        setProofTx(hash);
        say(`proof verified on-chain. SOLVENT at mark ${fmt(mark)}. size stayed hidden`, "ok", hash ? explorerTx(hash) : undefined);
      } else {
        // prove_solvent would revert (contract requires solvent == 1); the
        // position is underwater and can be liquidated instead.
        setStatus("liquidatable");
        say(`proof shows LIQUIDATABLE at mark ${fmt(mark)}. solvency cannot be proven on-chain`, "warn");
      }
    } catch (e) {
      say(`prove failed: ${errMsg(e)}`, "warn");
    } finally {
      setBusy(null);
    }
  };

  // Set the crash price, then submit the underwater proof to liquidate on-chain.
  const liquidate = async () => {
    if (!wallet || !proof || proof.solvent) return;
    setBusy("liquidate");
    say("submitting liquidation proof to Stellar (sign in Freighter)...", "zk");
    try {
      await onChain(wallet).setPrice(mark);
      const hash = await onChain(wallet).liquidate(wallet, proof.proof, proof.publicSignals);
      setLiquidated(true);
      setProofTx(hash);
      say(`liquidated on-chain. bounty ${fmt(pos.collateral)} released to liquidator`, "ok", hash ? explorerTx(hash) : undefined);
    } catch (e) {
      say(`liquidation failed: ${errMsg(e)}`, "warn");
    } finally {
      setBusy(null);
    }
  };

  const hiddenOrOpen = opened && commitment;

  return (
    <div className="app">
      <div className="controls">
        <div className="pricepill">
          <span className="dot" /> MARK <b>{fmt(mark)}</b>
        </div>
        <button className="btn ghost" onClick={connect}>
          {wallet ? short(wallet, 5, 4) : "CONNECT WALLET"}
        </button>
      </div>

      <section className="hero">
        <h1>
          CONFIDENTIAL PERPS
          <br />
          <span className="accent">ON STELLAR</span>
        </h1>
        <p>
          Trade leverage with your size, entry and collateral kept secret. Solvency and
          liquidation are settled by a zero-knowledge proof, verified on-chain. The network
          learns a single bit, never your position.
        </p>
        <div className="chips">
          <span>GROTH16</span>
          <span>BLS12-381</span>
          <span>POSEIDON COMMIT</span>
          <span>BROWSER PROVING</span>
        </div>
      </section>

      <section className="panel notch marketpanel">
        <div className="phead">
          <h2>OBSCURA-PERP</h2>
          <span className="badge chain">MARK {fmt(mark)}</span>
        </div>
        <Chart mark={mark} entry={pos.entry} liq={eco.liqPrice} />
      </section>

      <main className="grid">
        {/* LEFT: private */}
        <div className="panel notch">
          <div className="phead">
            <h2>YOUR POSITION</h2>
            <span className="badge priv">PRIVATE / LOCAL ONLY</span>
          </div>

          <div className="fields">
            <NumberField label="SIZE (contracts)" v={pos.size} set={setNum("size")} step={0.1} />
            <NumberField label="ENTRY PRICE" v={pos.entry} set={setNum("entry")} step={10} />
            <NumberField label="COLLATERAL (USDC)" v={pos.collateral} set={setNum("collateral")} step={50} />
            <NumberField label="MAINT. MARGIN (bps)" v={pos.mmrBps} set={setNum("mmrBps")} step={50} />
          </div>

          <div className="stats">
            <Stat k="NOTIONAL" v={fmt(pos.size * mark)} />
            <Stat k="PnL" v={fmt(eco.pnl)} tone={eco.pnl >= 0 ? "up" : "down"} />
            <Stat k="EQUITY" v={fmt(eco.equity)} tone={eco.equity >= eco.maintenance ? "up" : "down"} />
            <Stat k="MAINT. MARGIN" v={fmt(eco.maintenance)} />
            <Stat k="EST. LIQ. PRICE" v={fmt(eco.liqPrice)} />
            <Stat k="LOCAL STATUS" v={eco.solvent ? "SOLVENT" : "AT RISK"} tone={eco.solvent ? "up" : "down"} />
          </div>

          <div className="actions">
            <button className="btn solid" onClick={openPosition} disabled={busy !== null}>
              <span>{busy === "open" ? "OPENING..." : opened ? "RE-OPEN POSITION" : "OPEN POSITION"}</span>
              <span className="arw" aria-hidden>&#8594;</span>
            </button>
            <button className="btn solid" onClick={proveSolvency} disabled={busy !== null || !opened}>
              <span>{busy === "solvent" ? "PROVING..." : "PROVE SOLVENCY"}</span>
              <span className="arw" aria-hidden>&#8594;</span>
            </button>
          </div>
          <p className="fine">
            These numbers never leave your browser. Only the proof is signed with Freighter and
            sent to Stellar testnet.
          </p>
        </div>

        {/* RIGHT: on-chain */}
        <div className="panel notch">
          <div className="phead">
            <h2>ON-CHAIN VIEW</h2>
            <span className="badge chain">WHAT STELLAR SEES</span>
          </div>

          <div className="chainrow">
            <span className="ck">COMMITMENT</span>
            <span className="cv mono" data-testid="commitment">
              {hiddenOrOpen ? short(commitment!, 14, 10) : "-"}
            </span>
          </div>
          <div className="chainrow">
            <span className="ck">SIZE</span>
            <span className="cv redact">{hiddenOrOpen ? "\u25CF\u25CF\u25CF\u25CF\u25CF HIDDEN" : "-"}</span>
          </div>
          <div className="chainrow">
            <span className="ck">ENTRY</span>
            <span className="cv redact">{hiddenOrOpen ? "\u25CF\u25CF\u25CF\u25CF\u25CF HIDDEN" : "-"}</span>
          </div>
          <div className="chainrow">
            <span className="ck">COLLATERAL</span>
            <span className="cv redact">{hiddenOrOpen ? "\u25CF\u25CF\u25CF\u25CF\u25CF HIDDEN" : "-"}</span>
          </div>

          <div className={`statusbox ${status}`}>
            <span className="sk">SOLVENCY (PROVEN)</span>
            <span className="sv" data-testid="status">
              {liquidated
                ? "LIQUIDATED"
                : status === "none"
                  ? "NOT PROVEN"
                  : status === "solvent"
                    ? "SOLVENT"
                    : "LIQUIDATABLE"}
            </span>
          </div>

          {proof && (
            <div className="proofmeta">
              <div className="chainrow">
                <span className="ck">PROOF</span>
                <span className="cv ok">{proof.ok ? "VERIFIED" : "INVALID"}</span>
              </div>
              <div className="chainrow">
                <span className="ck">MARK USED</span>
                <span className="cv mono">{fmt(Number(proof.price) / 1_000_000)}</span>
              </div>
              <div className="chainrow">
                <span className="ck">STELLAR TX</span>
                {proofTx ? (
                  <a className="cv mono txlink" href={explorerTx(proofTx)} target="_blank" rel="noreferrer">
                    {short(proofTx, 8, 8)}
                  </a>
                ) : (
                  <span className="cv mono">{status === "liquidatable" ? "N/A (underwater)" : "-"}</span>
                )}
              </div>
            </div>
          )}
          <p className="fine">
            Proof verified on-chain with native BLS12-381 pairing on the deployed Soroban contract.
            Successful actions link to the real transaction on stellar.expert.
          </p>
        </div>
      </main>

      {/* LIQUIDATION */}
      <section className="panel notch liqpanel">
        <div className="phead">
          <h2>LIQUIDATION ENGINE</h2>
          <span className="badge chain">PERMISSIONLESS</span>
        </div>
        <div className="liqbody">
          <div className="slider">
            <label>
              MARK PRICE <b className="mono">{fmt(mark)}</b>
            </label>
            <input
              type="range"
              min={2000}
              max={4000}
              step={1}
              value={mark}
              onChange={(e) => {
                setMark(Number(e.target.value));
                setStatus("none");
                setProof(null);
                setProofTx(null);
              }}
            />
            <div className="scale">
              <span>2000</span>
              <span className="mono">est. liq {fmt(eco.liqPrice)}</span>
              <span>4000</span>
            </div>
          </div>
          <button
            className="btn danger"
            onClick={liquidate}
            disabled={busy !== null || !proof || proof.solvent || liquidated}
          >
            {liquidated
              ? "POSITION CLOSED"
              : busy === "liquidate"
                ? "LIQUIDATING..."
                : "PROVE UNDERWATER & LIQUIDATE"}
          </button>
        </div>
        <p className="fine">
          Anyone can liquidate, but only a valid proof with solvent = 0 at the live oracle price
          succeeds. Drag the price below the liquidation level, prove solvency (it will fail), then
          liquidate.
        </p>
      </section>

      <section className="logpanel">
        <div className="phead sm">
          <h3>ACTIVITY</h3>
        </div>
        <div className="loglist">
          {log.length === 0 && <div className="logline info">Open a position to begin.</div>}
          {log.map((l, i) => (
            <div key={i} className={`logline ${l.kind}`}>
              <span className="ts">{l.kind === "zk" ? "ZK" : l.kind === "ok" ? "OK" : l.kind === "warn" ? "!!" : ">>"}</span>
              <span>
                {l.t}
                {l.href && (
                  <>
                    {" "}
                    <a className="txlink" href={l.href} target="_blank" rel="noreferrer">
                      view tx
                    </a>
                  </>
                )}
              </span>
            </div>
          ))}
        </div>
      </section>

      <footer className="foot">
        <span>OBSCURA</span>
        <span className="mono">GROTH16 · BLS12-381 · STELLAR SOROBAN</span>
        <span>ZK LEVERAGE</span>
      </footer>
    </div>
  );
}

// Labeled numeric input with custom -/+ stepper buttons (native spinners are hidden in CSS).
function NumberField({
  label,
  v,
  set,
  step,
}: {
  label: string;
  v: number;
  set: (n: number) => void;
  step: number;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <div className="stepper">
        <button type="button" className="dec" aria-label={`decrease ${label}`} onClick={() => set(round4(Math.max(0, v - step)))}>
          &#8722;
        </button>
        <input
          type="number"
          value={v}
          step={step}
          onChange={(e) => set(Number(e.target.value))}
        />
        <button type="button" className="inc" aria-label={`increase ${label}`} onClick={() => set(round4(v + step))}>
          +
        </button>
      </div>
    </label>
  );
}

// One labeled metric cell, optionally tinted up (green) or down (red).
function Stat({ k, v, tone }: { k: string; v: string; tone?: "up" | "down" }) {
  return (
    <div className="stat">
      <span className="sk">{k}</span>
      <span className={`sv ${tone ?? ""}`}>{v}</span>
    </div>
  );
}
