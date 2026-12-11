// Pure parsing of a jsonParsed SPL Token / Token-2022 mint account into issuer powers.
// Copied from the OpenGuard Issuer Powers Registry (v0.1.0) and extended for Hands Off
// (Seeker Genesis Token detection). No I/O here.
import { SGT_GROUP_ADDRESS } from './known'

export type PowerKind =
  | "seize" | "freeze" | "pause" | "default-state" | "hook" | "fee" | "fee-withdraw"
  | "rescale" | "interest" | "confidential" | "close" | "mint" | "metadata" | "metadata-pointer"
  | "group" | "group-member";
export type Severity = "critical" | "high" | "medium" | "low";

/** Order used everywhere the powers are listed. */
export const POWER_ORDER: readonly PowerKind[] = [
  "seize", "freeze", "pause", "default-state", "hook", "fee", "fee-withdraw", "rescale", "interest",
  "confidential", "close", "mint", "metadata", "metadata-pointer", "group", "group-member",
];

export const POWER_INFO: Record<PowerKind, { label: string; severity: Severity; what: string }> = {
  seize: { label: "Seize", severity: "critical", what: "Permanent delegate: can transfer or burn tokens out of any holder's account without their signature." },
  freeze: { label: "Freeze", severity: "high", what: "Freeze authority: can freeze (and thaw) any holder's token account." },
  pause: { label: "Pause", severity: "high", what: "Pausable extension: can halt every transfer, mint and burn of the token." },
  "default-state": { label: "Default state", severity: "high", what: "Default account state: the issuer can make new token accounts start frozen, so nobody can receive the token until the issuer thaws them." },
  hook: { label: "Transfer hook", severity: "medium", what: "Transfer hook: can route every transfer through a program the issuer chooses, which can block transfers." },
  fee: { label: "Transfer fee", severity: "medium", what: "Transfer fee config: can set or raise a fee on every transfer." },
  "fee-withdraw": { label: "Fee withdraw", severity: "low", what: "Can withdraw transfer fees withheld in holders' accounts." },
  rescale: { label: "Rescale", severity: "medium", what: "Scaled UI amount: can change the multiplier applied to every displayed balance." },
  interest: { label: "Interest rate", severity: "medium", what: "Interest-bearing config: can change the displayed interest rate." },
  confidential: { label: "Confidential transfers", severity: "low", what: "Confidential transfer authority: controls approval of confidential (encrypted-amount) accounts." },
  close: { label: "Close mint", severity: "low", what: "Mint close authority: can close the mint account once supply is zero." },
  mint: { label: "Mint", severity: "medium", what: "Mint authority: can create new supply." },
  metadata: { label: "Edit metadata", severity: "low", what: "Can change the token's on-chain name, symbol and metadata link." },
  "metadata-pointer": { label: "Metadata pointer", severity: "low", what: "Can point the token at a different metadata account." },
  group: { label: "Group pointer", severity: "low", what: "Can change the token's group pointer." },
  "group-member": { label: "Group member pointer", severity: "low", what: "Can change the token's group member pointer." },
};

export interface Power {
  kind: PowerKind;
  /** Key that holds the power. Null for switches the issuer controls through another power (e.g. default-state). */
  key: string | null;
  /** Machine-readable current setting, compared by the change detector (e.g. "paused=false", "bps=0"). */
  setting: string;
  /** Plain-language current state. */
  state: string;
}

export interface MintFacts {
  program: "spl-token" | "token-2022";
  supplyRaw: string;
  decimals: number;
  /** Token-2022 extension names found on the mint, in on-chain order. */
  extensions: string[];
  nonTransferable: boolean;
  /** True when this mint is a Seeker Genesis Token (group member AND metadata pointer both point at the SGT group). */
  seekerGenesis: boolean;
  powers: Power[];
}

const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const KEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const isKey = (v: unknown): v is string => typeof v === "string" && KEY_RE.test(v);
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const str = (v: unknown): string => (typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? String(v).slice(0, 64) : "null");

/** Parse one getMultipleAccounts(jsonParsed) entry. Returns null if it is not a mint. */
export function parseMint(account: unknown): MintFacts | null {
  const acc = obj(account);
  const parsed = obj(obj(acc.data).parsed);
  if (parsed.type !== "mint") return null;
  const info = obj(parsed.info);
  const decimals = Number(info.decimals);
  const supplyRaw = typeof info.supply === "string" && /^\d{1,30}$/.test(info.supply) ? info.supply : null;
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18 || supplyRaw === null) return null;

  const powers: Power[] = [];
  const add = (kind: PowerKind, key: unknown, setting: string, state: string) => {
    if (powers.some((p) => p.kind === kind)) return;
    powers.push({ kind, key: isKey(key) ? key : null, setting, state });
  };
  const freezeKey = isKey(info.freezeAuthority) ? info.freezeAuthority : null;
  if (isKey(info.mintAuthority)) add("mint", info.mintAuthority, "set", "can mint new supply");
  if (freezeKey) add("freeze", freezeKey, "set", "can freeze any holder's account");

  const extensions: string[] = [];
  let nonTransferable = false;
  let sgtGroup = false;
  let sgtPointer = false;
  for (const raw of Array.isArray(info.extensions) ? info.extensions.slice(0, 64) : []) {
    const e = obj(raw);
    const name = typeof e.extension === "string" ? e.extension.slice(0, 64) : "unknown";
    extensions.push(name);
    const s = obj(e.state);
    switch (name) {
      case "permanentDelegate":
        if (isKey(s.delegate)) add("seize", s.delegate, "set", "can move or burn tokens from any account");
        break;
      case "pausableConfig": {
        const paused = s.paused === true;
        if (isKey(s.authority)) add("pause", s.authority, `paused=${paused}`, paused ? "PAUSED now: no transfers" : "can halt all transfers (not paused)");
        else if (paused) add("pause", null, "paused=true", "PAUSED now, and no key can unpause");
        break;
      }
      case "defaultAccountState": {
        const st = str(s.accountState);
        if (st === "frozen") add("default-state", freezeKey, "state=frozen", "new accounts start frozen until thawed");
        else if (freezeKey) add("default-state", freezeKey, `state=${st}`, "new accounts start open; the freeze key can switch this to frozen");
        break;
      }
      case "transferHook":
        if (isKey(s.authority) || isKey(s.programId))
          add("hook", s.authority, `program=${isKey(s.programId) ? s.programId : "none"}`, isKey(s.programId) ? `hook program set: ${s.programId}` : "no hook program today; can be switched on");
        break;
      case "transferFeeConfig": {
        const bps = Number(obj(s.newerTransferFee).transferFeeBasisPoints);
        const b = Number.isFinite(bps) ? bps : -1;
        if (isKey(s.transferFeeConfigAuthority)) add("fee", s.transferFeeConfigAuthority, `bps=${b}`, b >= 0 ? `${b} bps fee today; can be changed` : "fee can be changed");
        if (isKey(s.withdrawWithheldAuthority)) add("fee-withdraw", s.withdrawWithheldAuthority, "set", "can withdraw withheld fees");
        break;
      }
      case "scaledUiAmountConfig": {
        const m = str(s.multiplier);
        if (isKey(s.authority)) add("rescale", s.authority, `multiplier=${m}`, `can change the balance multiplier (now ${m})`);
        break;
      }
      case "interestBearingConfig": {
        const r = str(s.currentRate);
        if (isKey(s.rateAuthority)) add("interest", s.rateAuthority, `rate=${r}`, `can change the interest rate (now ${r} bps)`);
        break;
      }
      case "confidentialTransferMint":
        if (isKey(s.authority)) add("confidential", s.authority, `autoApprove=${str(s.autoApproveNewAccounts)}`, s.autoApproveNewAccounts === true ? "confidential accounts auto-approved" : "approves confidential accounts one by one");
        break;
      case "mintCloseAuthority":
        if (isKey(s.closeAuthority)) add("close", s.closeAuthority, "set", "can close the mint when supply is zero");
        break;
      case "tokenMetadata":
        if (isKey(s.updateAuthority)) add("metadata", s.updateAuthority, "set", "can edit name, symbol and metadata link");
        break;
      case "metadataPointer":
        if (s.metadataAddress === SGT_GROUP_ADDRESS) sgtPointer = true;
        if (isKey(s.authority)) add("metadata-pointer", s.authority, `address=${isKey(s.metadataAddress) ? s.metadataAddress : "none"}`, "can repoint the metadata account");
        break;
      case "groupPointer":
        if (isKey(s.authority)) add("group", s.authority, "set", "can change the group pointer");
        break;
      case "groupMemberPointer":
        if (isKey(s.authority)) add("group-member", s.authority, "set", "can change the group member pointer");
        break;
      case "tokenGroupMember":
        if (s.group === SGT_GROUP_ADDRESS) sgtGroup = true;
        break;
      case "nonTransferable":
        nonTransferable = true;
        break;
    }
  }
  powers.sort((a, b) => POWER_ORDER.indexOf(a.kind) - POWER_ORDER.indexOf(b.kind));
  const program = acc.owner === TOKEN_2022 ? "token-2022" : "spl-token";
  return { program, supplyRaw, decimals, extensions, nonTransferable, seekerGenesis: program === "token-2022" && sgtGroup && sgtPointer, powers };
}

/** Whole-token amount from a raw u64 string, without float overflow on the integer part. */
export function uiAmount(raw: string, decimals: number): number {
  const s = raw.padStart(decimals + 1, "0");
  const whole = s.slice(0, s.length - decimals);
  const frac = decimals ? s.slice(s.length - decimals) : "0";
  return Number(`${whole}.${frac}`);
}

/** Stable fingerprint of everything the change detector watches (not supply, which moves every block). */
export function fingerprint(f: MintFacts | null): string {
  if (!f) return "absent";
  const p = f.powers.map((x) => `${x.kind}:${x.key ?? "-"}:${x.setting}`).sort().join("|");
  return `${f.program};nt=${f.nonTransferable};ext=${[...f.extensions].sort().join(",")};${p}`;
}

/** Overall status for the badge and list. */
export type Level = "seizable" | "freezable" | "pausable" | "issuer-controls" | "none";
export function level(f: MintFacts | null): Level {
  if (!f) return "none";
  const k = new Set(f.powers.map((p) => p.kind));
  if (k.has("seize")) return "seizable";
  if (k.has("freeze") || f.powers.some((p) => p.kind === "default-state" && p.setting === "state=frozen")) return "freezable";
  if (k.has("pause")) return "pausable";
  if (f.powers.length) return "issuer-controls";
  return "none";
}
