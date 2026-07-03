import {
  isConnected,
  requestAccess,
  getAddress,
  signTransaction as freighterSign,
} from "@stellar/freighter-api";

// True if the Freighter extension is installed and reachable.
export async function hasFreighter(): Promise<boolean> {
  try {
    const r = await isConnected();
    return !!r.isConnected;
  } catch {
    return false;
  }
}

// Prompt Freighter for access and return the selected address.
export async function connectWallet(): Promise<string> {
  if (!(await hasFreighter())) {
    throw new Error("Freighter wallet not found. Install the Freighter extension.");
  }
  const r = await requestAccess();
  if (r.error) throw new Error(String(r.error));
  return r.address;
}

// Already-authorized address, or null if not connected.
export async function currentAddress(): Promise<string | null> {
  try {
    const r = await getAddress();
    return r.error || !r.address ? null : r.address;
  } catch {
    return null;
  }
}

// Adapter matching the stellar-sdk contract Client `signTransaction` option.
export async function signTransaction(
  xdr: string,
  opts?: { networkPassphrase?: string; address?: string },
): Promise<{ signedTxXdr: string; signerAddress: string }> {
  const r = await freighterSign(xdr, opts);
  if (r.error) throw new Error(String(r.error));
  return { signedTxXdr: r.signedTxXdr, signerAddress: r.signerAddress };
}
