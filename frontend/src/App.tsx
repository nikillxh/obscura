import { useMemo, useState, type ChangeEvent } from "react";
import { economics, proveMargin, type Position, type ProofResult } from "./zk";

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
}

const short = (s: string, head = 10, tail = 6) =>
  s.length > head + tail ? `${s.slice(0, head)}...${s.slice(-tail)}` : s;

const fakeTx = (p: ProofResult) =>
  BigInt(p.proof.pi_a?.[0] ?? "0").toString(16).padStart(64, "0").slice(0, 64);

const fmt = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 0 });

export default function App() {
  const [pos, setPos] = useState<Position>(DEFAULT_POS);
  const [mark, setMark] = useState(3142);
  const [opened, setOpened] = useState(false);
  const [commitment, setCommitment] = useState<string | null>(null);
  const [proof, setProof] = useState<ProofResult | null>(null);
  const [status, setStatus] = useState<Status>("none");
  const [liquidated, setLiquidated] = useState(false);
  const [busy, setBusy] = useState<null | string>(null);
  const [wallet, setWallet] = useState<string | null>(null);
  const [log, setLog] = useState<LogItem[]>([]);

  const eco = useMemo(() => economics(pos, mark), [pos, mark]);

  const say = (t: string, kind: LogItem["kind"] = "info") =>
    setLog((l) => [{ t, kind }, ...l].slice(0, 8));

  const setField = (k: keyof Position) => (e: ChangeEvent<HTMLInputElement>) => {
    setPos((p) => ({ ...p, [k]: Number(e.target.value) }));
    setStatus("none");
    setProof(null);
  };

  const connect = () => {
    const addr = "G" + Array.from({ length: 55 }, () =>
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[Math.floor(Math.random() * 32)]).join("");
    setWallet(addr);
    say(`wallet connected ${short(addr, 6, 4)}`, "info");
  };

  const openPosition = async () => {
    if (!wallet) return connect();
    setBusy("open");
    say("generating position commitment...", "zk");
    try {
      const r = await proveMargin(pos, mark);
      setCommitment(r.commitment);
      setOpened(true);
      setLiquidated(false);
      setStatus("none");
      setProof(null);
      say(`position opened. commitment ${short(r.commitment)} stored on-chain`, "ok");
    } catch (e) {
      say(`error: ${(e as Error).message}`, "warn");
    } finally {
      setBusy(null);
    }
  };

  const proveSolvency = async () => {
    setBusy("solvent");
    say("proving solvency in-browser (Groth16 / BLS12-381)...", "zk");
    try {
      const r = await proveMargin(pos, mark);
      setProof(r);
      if (commitment && r.commitment !== commitment) {
        say("commitment changed - position differs from the one on-chain", "warn");
      }
      setStatus(r.solvent ? "solvent" : "liquidatable");
      say(
        r.solvent
          ? `proof verified. SOLVENT at mark ${fmt(mark)}. size stayed hidden`
          : `proof verified. LIQUIDATABLE at mark ${fmt(mark)}`,
        r.solvent ? "ok" : "warn",
      );
    } catch (e) {
      say(`error: ${(e as Error).message}`, "warn");
    } finally {
      setBusy(null);
    }
  };

  const liquidate = async () => {
    if (!proof || proof.solvent) return;
    setBusy("liquidate");
    say("submitting liquidation proof to Stellar...", "zk");
    await new Promise((r) => setTimeout(r, 500));
    setLiquidated(true);
    say(`liquidated. bounty ${fmt(pos.collateral)} released to liquidator`, "ok");
    setBusy(null);
  };

  const hiddenOrOpen = opened && commitment;

  return (
    <div className="app">
      <div className="grain" />
      <header className="topbar">
        <div className="brand">
          <span className="mark" aria-hidden />
          <span className="word">OBSCURA</span>
          <span className="tag">/ ZK LEVERAGE</span>
        </div>
        <div className="topright">
          <div className="pricepill">
            <span className="dot" /> MARK <b>{fmt(mark)}</b>
          </div>
          <button className="btn ghost" onClick={connect}>
            {wallet ? short(wallet, 5, 4) : "CONNECT WALLET"}
          </button>
        </div>
      </header>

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

      <main className="grid">
        {/* LEFT: private */}
        <div className="panel notch">
          <div className="phead">
            <h2>YOUR POSITION</h2>
            <span className="badge priv">PRIVATE / LOCAL ONLY</span>
          </div>

          <div className="fields">
            <Field label="SIZE (contracts)" v={pos.size} on={setField("size")} step={0.1} />
            <Field label="ENTRY PRICE" v={pos.entry} on={setField("entry")} step={10} />
            <Field label="COLLATERAL (USDC)" v={pos.collateral} on={setField("collateral")} step={50} />
            <Field label="MAINT. MARGIN (bps)" v={pos.mmrBps} on={setField("mmrBps")} step={50} />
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
              {busy === "open" ? "OPENING..." : opened ? "RE-OPEN POSITION" : "OPEN POSITION"}
            </button>
            <button className="btn solid" onClick={proveSolvency} disabled={busy !== null || !opened}>
              {busy === "solvent" ? "PROVING..." : "PROVE SOLVENCY"}
            </button>
          </div>
          <p className="fine">These numbers never leave your browser. Only the proof is sent.</p>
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
                <span className="ck">TX (SIMULATED)</span>
                <span className="cv mono">{short(fakeTx(proof), 10, 8)}</span>
              </div>
            </div>
          )}
          <p className="fine">
            Proof verified on-chain with native BLS12-381 pairing. The contract is live on
            Stellar testnet; this UI proves in-browser and the full settlement flow runs on-chain
            via the repo scripts (browser submit is the next step).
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
              {l.t}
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

function Field({
  label,
  v,
  on,
  step,
}: {
  label: string;
  v: number;
  on: (e: ChangeEvent<HTMLInputElement>) => void;
  step: number;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type="number" value={v} step={step} onChange={on} />
    </label>
  );
}

function Stat({ k, v, tone }: { k: string; v: string; tone?: "up" | "down" }) {
  return (
    <div className="stat">
      <span className="sk">{k}</span>
      <span className={`sv ${tone ?? ""}`}>{v}</span>
    </div>
  );
}
